import { z } from 'zod';
import { applyIdPatch, type PatchOp, type ProjectDocumentData } from '@gerak/scene-spec';
import { claudeModelsFor, defaultModelsFor, type QualityMode } from '../models';
import { AIError } from '../providers/errors';
import type { LLMProvider, Message, StructuredRequest, Usage } from '../providers/types';
import { buildEditPrompt } from '../prompts/build';
import { promptThemeOf } from '../pipeline';
import { decodePatch, formatPatchError, JsonPatchOp } from './patchOps';

export const EDIT_MAX_TOKENS = 2500;
export const EDIT_HISTORY_MAX = 10;

export { decodePatch };
export const EditPatchOp = JsonPatchOp;

export const EditOutput = z.strictObject({
  reply: z.string().min(1).max(600),
  patch: z.array(EditPatchOp).max(40),
  scope: z.enum(['element', 'scene', 'project']),
  needsRegenerate: z.strictObject({ sceneIds: z.array(z.string().min(1).max(60)).min(1).max(50), reason: z.string().min(1).max(300) }).optional(),
});
export type EditOutputData = z.infer<typeof EditOutput>;

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface EditFocus {
  sceneId?: string | undefined;
  elementId?: string | undefined;
}

export interface EditInput {
  project: ProjectDocumentData;
  request: string;
  focus?: EditFocus | undefined;
  /** Riwayat chat; hanya 10 terakhir yang dikirim. */
  history?: readonly ChatTurn[] | undefined;
  uiLanguage: string;
  mode?: QualityMode | undefined;
  /** Menimpa model (settings.ai.models.edit). */
  model?: string | undefined;
  /** Elemen `code` (Pro) boleh dibuat/diubah; diputuskan main. */
  allowCode?: boolean | undefined;
}

export interface EditWarning {
  code: 'REPAIRED';
}

export interface EditResult {
  reply: string;
  /** Operasi yang SUDAH terbukti valid bila diterapkan ke `input.project`. Kosong bila hanya menjawab atau `needsRegenerate`. */
  ops: PatchOp[];
  scope: 'element' | 'scene' | 'project';
  needsRegenerate?: { sceneIds: string[]; reason: string };
  /** Dokumen hasil patch (untuk pemanggil yang ingin menyimpan langsung) dan kebalikannya (batalkan tepat perubahan ini). */
  doc: ProjectDocumentData;
  inverse: PatchOp[];
  usage: Usage;
  repaired: boolean;
}

export interface EditCallbacks {
  signal?: AbortSignal | undefined;
  /** Teks balasan yang tumbuh selama mengalir (seluruhnya sampai saat ini, bukan potongan). */
  onReply?: ((reply: string) => void) | undefined;
}

/**
 * Ringkasan proyek untuk model: adegan terfokus dalam JSON lengkap, adegan lain hanya id + nama + elemen (id, tipe, nama).
 * Sengaja tanpa id proyek/cap waktu agar permintaan stabil (cache prompt dan rekaman replay).
 */
export function projectOutline(project: ProjectDocumentData, focus?: EditFocus): string {
  const focused = project.scenes.find((s) => s.id === focus?.sceneId) ?? undefined;
  const summarize = (els: ProjectDocumentData['scenes'][number]['elements']): unknown[] => els.map((e) => ({ id: e.id, type: e.type, name: e.name, ...(e.type === 'group' ? { children: summarize(e.children) } : {}) }));
  // Kode elemen `code` (≤ 8000 karakter) hanya dikirim bila elemen itu yang dipilih; selain itu cukup ringkasan + props.
  const trimCode = (els: ProjectDocumentData['scenes'][number]['elements']): unknown[] =>
    els.map((e) => {
      if (e.type === 'group') return { ...e, children: trimCode(e.children) };
      if (e.type !== 'code' || e.id === focus?.elementId) return e;
      return { ...e, source: `<${e.source.length} karakter; pilih elemen ini untuk menyunting kodenya>` };
    });
  return JSON.stringify({
    title: project.meta.title,
    language: project.meta.language,
    canvas: { width: project.settings.width, height: project.settings.height, fps: project.settings.fps },
    scenes: project.scenes.map((s) => (s === focused ? { ...s, elements: trimCode(s.elements) } : { id: s.id, name: s.name, durationInFrames: s.durationInFrames, elements: summarize(s.elements) })),
  });
}

const selectionText = (project: ProjectDocumentData, focus?: EditFocus): string => {
  if (!focus?.sceneId) return 'none';
  const scene = project.scenes.find((s) => s.id === focus.sceneId);
  if (!scene) return 'none';
  return focus.elementId ? `scene ${scene.id}, element ${focus.elementId}` : `scene ${scene.id}`;
};

function messagesFor(input: EditInput): Message[] {
  const prompt = buildEditPrompt({
    uiLanguage: input.uiLanguage,
    theme: promptThemeOf(input.project),
    request: input.request,
    projectOutline: projectOutline(input.project, input.focus),
    selection: selectionText(input.project, input.focus),
    ...(input.allowCode ? { allowCode: true } : {}),
  });
  const history: Message[] = (input.history ?? []).slice(-EDIT_HISTORY_MAX).map((t) => ({ role: t.role, content: t.text }));
  // Pesan harus diawali `user` dan bergantian: buang `assistant` yang membuka riwayat.
  while (history[0]?.role === 'assistant') history.shift();
  return [...history, ...prompt.messages];
}

export function editRequest(input: EditInput, extra: Message[] = []): StructuredRequest<EditOutputData> {
  const prompt = buildEditPrompt({
    uiLanguage: input.uiLanguage,
    theme: promptThemeOf(input.project),
    request: input.request,
    projectOutline: projectOutline(input.project, input.focus),
    selection: selectionText(input.project, input.focus),
    ...(input.allowCode ? { allowCode: true } : {}),
  });
  return {
    model: input.model ?? claudeModelsFor(input.mode ?? 'balanced').edit,
    system: prompt.system,
    messages: [...messagesFor(input), ...extra],
    maxTokens: EDIT_MAX_TOKENS,
    effort: 'low',
    schema: EditOutput,
    schemaName: 'EditOutput',
  };
}

type Attempt = { ok: true; output: EditOutputData; ops: PatchOp[]; doc: ProjectDocumentData; inverse: PatchOp[] } | { ok: false; problems: string[] };

/** Memvalidasi satu keluaran model: skema → dekode → terapkan ke SALINAN proyek (validasi dokumen penuh). */
function attempt(project: ProjectDocumentData, data: unknown): Attempt {
  const parsed = EditOutput.safeParse(data);
  if (!parsed.success) return { ok: false, problems: parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`) };
  const decoded = decodePatch(parsed.data.patch);
  if (!decoded.ok) return { ok: false, problems: [decoded.message] };
  if (decoded.ops.length === 0) return { ok: true, output: parsed.data, ops: [], doc: project, inverse: [] };
  const applied = applyIdPatch(project, decoded.ops);
  if (!applied.ok) return { ok: false, problems: [formatPatchError(applied.error)] };
  return { ok: true, output: parsed.data, ops: decoded.ops, doc: applied.doc, inverse: applied.inverse };
}

/** Pengekstrak nilai string properti `reply` dari JSON yang masih mengalir (mengurai escape; berhenti di tanda kutip penutup). */
export function partialReply(text: string): string | undefined {
  const m = /"reply"\s*:\s*"/.exec(text);
  if (!m) return undefined;
  let out = '';
  for (let i = m.index + m[0].length; i < text.length; i += 1) {
    const c = text[i]!;
    if (c === '"') return out;
    if (c !== '\\') {
      out += c;
      continue;
    }
    const n = text[i + 1];
    if (n === undefined) return out; // escape terpotong
    if (n === 'u') {
      const hex = text.slice(i + 2, i + 6);
      if (hex.length < 4) return out;
      out += String.fromCharCode(parseInt(hex, 16));
      i += 5;
    } else {
      out += n === 'n' ? '\n' : n === 't' ? '\t' : n;
      i += 1;
    }
  }
  return out;
}

const REPAIR_NOTE = (problems: string[]) =>
  `Your previous answer could not be applied:\n${problems.map((p) => `- ${p}`).join('\n')}\nReturn a corrected complete JSON answer (reply, patch, scope). Fix only what is wrong; keep paths ID-based and put each value in "valueJson" as JSON text.`;

/**
 * Stage 5 — EDIT via chat (docs/04). Satu panggilan streaming (balasan tampil selagi mengalir); keluaran divalidasi dan
 * DICOBA pada salinan proyek. Gagal → satu kali REPAIR; tetap gagal → `AIError('INVALID_OUTPUT')` dan dokumen tak disentuh.
 */
export async function runEdit(provider: LLMProvider, input: EditInput, callbacks: EditCallbacks = {}): Promise<EditResult> {
  const model = input.model ?? defaultModelsFor(provider.id, input.mode ?? 'balanced').edit;
  const resolvedInput = { ...input, model };
  const request = editRequest(resolvedInput);
  let text = '';
  let usage: Usage = { input: 0, output: 0 };
  let stopReason = '';
  let shown = '';
  for await (const chunk of provider.streamStructured(request, callbacks.signal)) {
    if (chunk.type === 'done') {
      usage = chunk.usage;
      stopReason = chunk.stopReason;
      continue;
    }
    text += chunk.text;
    const reply = partialReply(text);
    if (reply !== undefined && reply !== shown) {
      shown = reply;
      callbacks.onReply?.(reply);
    }
  }
  if (stopReason === 'max_tokens') throw new AIError('OUTPUT_TRUNCATED', 'Balasan edit terpotong sebelum selesai');
  if (stopReason === 'refusal') throw new AIError('REFUSAL', 'Model menolak permintaan ini');

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = undefined;
  }
  let first = data === undefined ? ({ ok: false, problems: ['Output is not valid JSON.'] } as Attempt) : attempt(input.project, data);
  let repaired = false;
  if (!first.ok) {
    repaired = true;
    const second = await provider.structured(editRequest(resolvedInput, [{ role: 'assistant', content: text }, { role: 'user', content: REPAIR_NOTE(first.problems) }]), callbacks.signal);
    usage = { ...usage, input: usage.input + second.usage.input, output: usage.output + second.usage.output, cacheRead: (usage.cacheRead ?? 0) + (second.usage.cacheRead ?? 0) };
    if (second.stopReason === 'max_tokens') throw new AIError('OUTPUT_TRUNCATED', 'Perbaikan edit terpotong sebelum selesai');
    first = attempt(input.project, second.data);
    if (!first.ok) throw new AIError('INVALID_OUTPUT', `Perubahan dari chat tidak bisa diterapkan: ${first.problems.slice(0, 2).join(' | ')}`);
  }
  const { output, ops, doc, inverse } = first;
  const needs = output.needsRegenerate;
  // Permintaan regenerasi tidak boleh sekaligus membawa patch setengah jadi: patch diabaikan agar dokumen tak berubah diam-diam.
  return {
    reply: output.reply,
    ops: needs ? [] : ops,
    scope: output.scope,
    ...(needs ? { needsRegenerate: needs } : {}),
    doc: needs ? input.project : doc,
    inverse: needs ? [] : inverse,
    usage,
    repaired,
  };
}
