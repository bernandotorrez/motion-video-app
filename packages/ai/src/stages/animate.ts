import {
  choreographScene,
  formatIssuesForLLM,
  issuesFromZod,
  LLMScene,
  makeIssue,
  newId,
  secToFrames,
  validateDocument,
  type Issue,
  type ProjectDocumentData,
  type SceneData,
  type StoryboardSceneData,
  type ValidationContext,
} from '@gerak/scene-spec';
import { searchIcons } from '../icons/search';
import { libraryCandidateLines, type LibraryIndex } from '../library/search';
import { claudeModelsFor, defaultModelsFor, type QualityMode } from '../models';
import { AIError } from '../providers/errors';
import { assertAnimateContextTokens } from '../providers/probe';
import { replaceAllCode, sceneHasCode, type CodeSmokeTester } from './codeSmoke';
import type { LLMProvider, StructuredRequest, Usage } from '../providers/types';
import { buildScenePrompt, type ScenePromptInput } from '../prompts/build';
import type { PromptCanvas, PromptTheme } from '../prompts/types';

export const ANIMATE_MAX_TOKENS = 12_000;
export const DEFAULT_CONCURRENCY = 4;
const MAX_CONCURRENCY = 8;
const SUMMARY_CHARS = 160;
const ICON_LIMIT = 30;
const LIBRARY_LIMIT = 40;

export interface AnimateSceneSpec {
  /** Id adegan storyboard yang dianimasikan. */
  storyboardId: string;
  /** Durasi akhir (mis. dari voiceover). Kosong = `targetDurationSec` storyboard. */
  durationInFrames?: number;
  wordTimings?: readonly { word: string; frame: number }[];
  userAssets?: readonly string[];
}

export interface AnimateInput {
  /** Dokumen proyek: kanvas/fps/aspect dari `settings`, adegan dari `storyboard`. */
  project: ProjectDocumentData;
  theme: PromptTheme;
  /** Subset adegan yang dibuat (mis. satu adegan untuk Regenerate). Kosong = seluruh storyboard berurutan. */
  scenes?: readonly AnimateSceneSpec[];
  mode?: QualityMode;
  /** Menimpa model adegan (settings.ai.models.scene / profil kustom). */
  model?: string;
  /** Panggilan paralel (1–8, bawaan 4). */
  concurrency?: number;
  /** Pustaka tema; tanpa ini daftar kandidat visual kosong dan model diminta memakai `source.request`. */
  library?: LibraryIndex;
  /** Pencari ikon; bawaan: indeks ikon lokal (30 teratas, `set/nama`). */
  findIcons?: (query: string) => Promise<readonly string[]>;
  /** Konteks validasi (ikon/ID pustaka yang sah, warna tema). */
  validation?: ValidationContext;
  makeId?: () => string;
  now?: () => Date;
  /** Elemen `code` (Pro) boleh dipakai; diputuskan main (lisensi + pengaturan). Bawaan: tidak. */
  allowCode?: boolean;
  /** Uji asap runtime elemen code (disuntik main). */
  codeSmoke?: CodeSmokeTester;
}

export interface AnimateCallbacks {
  onSceneStart?: (index: number, storyboardId: string) => void;
  /** Dipanggil begitu SATU adegan selesai (urutan selesai, bukan urutan indeks). */
  onSceneDone?: (outcome: AnimateOutcome) => void;
  signal?: AbortSignal;
}

interface OutcomeBase {
  /** Posisi dalam daftar adegan yang diminta. */
  index: number;
  storyboardId: string;
}

export interface OkBody {
  status: 'ok';
  scene: SceneData;
  warnings: Issue[];
  usage: Usage;
  model: string;
}

/** Keluaran AI tidak lolos validasi: bahan Stage REPAIR (JSON asli + daftar masalah, path relatif terhadap adegan). */
export interface InvalidBody {
  status: 'invalid';
  /** Id adegan yang sudah dialokasikan; dipakai ulang oleh REPAIR agar id tidak berubah antar putaran. */
  sceneId: string;
  raw: unknown;
  rawText: string;
  issues: Issue[];
  usage: Usage;
  model: string;
  truncated: boolean;
}

export type AnimateOutcome =
  | (OutcomeBase & OkBody)
  | (OutcomeBase & InvalidBody)
  | (OutcomeBase & { status: 'failed'; error: AIError })
  | (OutcomeBase & { status: 'cancelled' });

export interface AnimateResult {
  /** Berurutan menurut permintaan (bukan urutan selesai). */
  outcomes: AnimateOutcome[];
  usage: Usage;
  cancelled: boolean;
}

export const addUsage = (a: Usage, b: Usage): Usage => ({
  input: a.input + b.input,
  output: a.output + b.output,
  cacheRead: (a.cacheRead ?? 0) + (b.cacheRead ?? 0),
  cacheWrite: (a.cacheWrite ?? 0) + (b.cacheWrite ?? 0),
});

const clip = (text: string) => {
  const one = text.replace(/\s+/g, ' ').trim();
  return one.length > SUMMARY_CHARS ? `${one.slice(0, SUMMARY_CHARS - 1)}…` : one;
};
const summarize = (sb: StoryboardSceneData) => clip(`${sb.title}: ${sb.visualIntent}`);

export function canvasOf(project: ProjectDocumentData): PromptCanvas {
  const { width, height, fps, aspect } = project.settings;
  return { width, height, fps, aspect };
}

/** Permintaan terstruktur satu adegan. Dipakai juga oleh pembuat fixture agar hash rekaman selalu sama dengan permintaan nyata. */
export function animateRequest(prompt: ScenePromptInput, mode: QualityMode = 'balanced', model?: string): StructuredRequest<unknown> {
  const built = buildScenePrompt(prompt);
  return {
    model: model ?? claudeModelsFor(mode).scene,
    system: built.system,
    messages: built.messages,
    maxTokens: ANIMATE_MAX_TOKENS,
    effort: 'medium',
    schema: LLMScene,
    schemaName: 'LLMScene',
  };
}

// Kueri berasal dari teks storyboard (hasil AI, bukan ketikan pengguna): kecocokan pasti cukup dan tidak memblokir main process.
const defaultIcons = async (query: string): Promise<string[]> => (await searchIcons(query, ICON_LIMIT, { fuzzy: false })).map((h) => `${h.set}/${h.name}`);

/** Susun masukan prompt satu adegan: konteks tetangga, kandidat ikon (lokal) dan pustaka, durasi. */
export async function scenePromptFor(input: AnimateInput, specs: readonly AnimateSceneSpec[], index: number): Promise<{ prompt: ScenePromptInput; storyboard: StoryboardSceneData; frames: number }> {
  const spec = specs[index]!;
  const storyboard = input.project.storyboard.find((s) => s.id === spec.storyboardId);
  if (!storyboard) throw new AIError('BAD_REQUEST', `Adegan storyboard "${spec.storyboardId}" tidak ada di proyek`);
  const canvas = canvasOf(input.project);
  const frames = spec.durationInFrames ?? secToFrames(storyboard.targetDurationSec, canvas.fps);
  // Tetangga menurut urutan storyboard (bukan urutan permintaan), supaya Regenerate satu adegan tetap punya konteks.
  const ordered = [...input.project.storyboard].sort((a, b) => a.order - b.order);
  const at = ordered.findIndex((s) => s.id === storyboard.id);
  const prev = at > 0 ? ordered[at - 1] : undefined;
  const next = at >= 0 ? ordered[at + 1] : undefined;
  const query = `${storyboard.title} ${storyboard.visualIntent}`;
  const icons = await (input.findIcons ?? defaultIcons)(query);
  const hits = input.library?.search(query, { themeId: input.theme.id, limit: LIBRARY_LIMIT }) ?? [];
  return {
    storyboard,
    frames,
    prompt: {
      canvas,
      theme: input.theme,
      index: at >= 0 ? at + 1 : index + 1,
      total: ordered.length,
      scene: {
        title: storyboard.title,
        layoutHint: storyboard.layoutHint ?? 'none',
        narration: storyboard.narration,
        onScreenText: storyboard.onScreenText ?? '',
        visualIntent: storyboard.visualIntent,
      },
      durationInFrames: frames,
      ...(input.allowCode ? { allowCode: true } : {}),
      ...(spec.wordTimings ? { wordTimings: spec.wordTimings } : {}),
      ...(prev ? { prevSummary: summarize(prev) } : {}),
      ...(next ? { nextSummary: summarize(next) } : {}),
      iconCandidates: [...icons],
      libraryCandidates: libraryCandidateLines(hits),
      userAssets: spec.userAssets ?? [],
    },
  };
}

/** Isu terhadap adegan (bukan dokumen): buang awalan `/scenes/0` / `/scenes/@id` agar cocok dengan JSON yang dilihat model. */
function relativize(issue: Issue, sceneId: string): Issue {
  return {
    ...issue,
    path: issue.path.replace(/^\/scenes\/0(?=\/|$)/, ''),
    idPath: issue.idPath.replace(new RegExp(`^/scenes/@${sceneId}(?=/|$)`), ''),
  };
}

const warningText = (i: Issue) => `${i.rule}: ${i.message}`.slice(0, 300);

/** Validasi keluaran model → adegan lengkap (id, storyboardId, generatedBy) atau bahan REPAIR. Murni (tanpa jaringan). */
export function assembleScene(args: {
  data: unknown;
  rawText: string;
  stopReason: string;
  usage: Usage;
  model: string;
  provider: string;
  project: ProjectDocumentData;
  storyboard: StoryboardSceneData;
  frames: number;
  validation?: ValidationContext;
  sceneId: string;
  now: Date;
  allowCode?: boolean;
}): OkBody | InvalidBody {
  const invalid = (issues: Issue[], truncated = false) => ({ status: 'invalid' as const, sceneId: args.sceneId, raw: args.data, rawText: args.rawText, issues, usage: args.usage, model: args.model, truncated });

  if (args.stopReason === 'max_tokens') {
    return invalid([makeIssue({}, 'error', 'output/truncated', '', 'Keluaran terpotong (batas token tercapai); perkecil adegan atau ulangi')], true);
  }
  if (args.data === undefined) return invalid([makeIssue({}, 'error', 'output/not-json', '', 'Keluaran bukan JSON yang valid')]);

  const parsed = LLMScene.safeParse(args.data);
  if (!parsed.success) return invalid(issuesFromZod(parsed.error, args.data));

  const warnings: string[] = [];
  if (parsed.data.durationInFrames !== args.frames) {
    warnings.push(`duration: durasi dari AI (${parsed.data.durationInFrames} frame) diganti ke durasi yang diminta (${args.frames} frame)`);
  }
  const raw: SceneData = {
    ...parsed.data,
    id: args.sceneId,
    storyboardId: args.storyboard.id,
    durationInFrames: args.frames,
    generatedBy: { provider: args.provider, model: args.model, at: args.now.toISOString() },
  };
  // Elemen code tanpa izin (Pro) tidak pernah lolos: diganti ilustrasi agar pengguna Gratis tetap mendapat adegan utuh.
  const gated = !args.allowCode && sceneHasCode(raw) ? replaceAllCode(raw) : raw;
  if (gated !== raw) warnings.push('code: elemen kode animasi adalah fitur Pro; diganti ilustrasi');
  // Model cenderung menumpuk semua entrance di detik pertama lalu membeku: ritme dijamin di sini (deterministik).
  const scene = choreographScene(gated, args.project.settings.fps).scene;

  const doc: ProjectDocumentData = { ...args.project, storyboard: [args.storyboard], scenes: [scene] };
  const result = validateDocument(doc, args.validation);
  if (!result.ok) return invalid(result.errors.map((i) => relativize(i, args.sceneId)));

  const all = [...warnings, ...result.warnings.map(warningText)].slice(0, 50);
  const final: SceneData = all.length > 0 ? { ...result.doc.scenes[0]!, validation: { warnings: all } } : result.doc.scenes[0]!;
  return { status: 'ok', scene: final, warnings: result.warnings.map((i) => relativize(i, args.sceneId)), usage: args.usage, model: args.model };
}

/** Teks masalah untuk prompt REPAIR (T-047). */
export const describeIssues = formatIssuesForLLM;

/**
 * Stage 3 — ANIMATE. Satu panggilan per adegan, paralel (bawaan 4). Adegan pertama berjalan SENDIRIAN lebih dulu agar
 * blok system ter-cache ditulis sekali; sisanya membaca cache (tanpa ini N panggilan serentak membayar N× cache write).
 * Pembatalan: panggilan yang berjalan dihentikan lewat `signal`, yang belum mulai tidak pernah dikirim (`cancelled`).
 * Kegagalan satu adegan tidak menghentikan adegan lain.
 */
export async function animate(provider: LLMProvider, input: AnimateInput, callbacks: AnimateCallbacks = {}): Promise<AnimateResult> {
  assertAnimateContextTokens(provider.capabilities);
  const resolvedModel = input.model ?? defaultModelsFor(provider.id, input.mode ?? 'balanced').scene;
  const specs: readonly AnimateSceneSpec[] =
    input.scenes ?? [...input.project.storyboard].sort((a, b) => a.order - b.order).map((s) => ({ storyboardId: s.id }));
  const concurrency = Math.min(MAX_CONCURRENCY, Math.max(1, Math.floor(input.concurrency ?? DEFAULT_CONCURRENCY)));
  const makeId = input.makeId ?? newId;
  const now = input.now ?? (() => new Date());
  const { signal } = callbacks;
  // Id dialokasikan menurut indeks (bukan urutan selesai) agar hasil tidak bergantung penjadwalan paralel.
  const sceneIds = specs.map(() => makeId());
  const outcomes = new Array<AnimateOutcome | undefined>(specs.length);

  const finish = (outcome: AnimateOutcome) => {
    outcomes[outcome.index] = outcome;
    callbacks.onSceneDone?.(outcome);
  };

  const runOne = async (index: number): Promise<void> => {
    const storyboardId = specs[index]!.storyboardId;
    if (signal?.aborted) return finish({ status: 'cancelled', index, storyboardId });
    try {
      const { prompt, storyboard, frames } = await scenePromptFor(input, specs, index);
      callbacks.onSceneStart?.(index, storyboardId);
      const request = animateRequest(prompt, input.mode, resolvedModel);
      const result = await provider.structured(request, signal);
      const assembled = assembleScene({
        data: result.data,
        rawText: result.rawText,
        stopReason: result.stopReason,
        usage: result.usage,
        model: request.model,
        provider: provider.id,
        project: input.project,
        storyboard,
        frames,
        ...(input.validation ? { validation: input.validation } : {}),
        sceneId: sceneIds[index]!,
        now: now(),
        ...(input.allowCode ? { allowCode: true } : {}),
      });
      finish({ ...assembled, index, storyboardId });
    } catch (error) {
      if (signal?.aborted || (error instanceof AIError && error.code === 'CANCELLED')) return finish({ status: 'cancelled', index, storyboardId });
      finish({ status: 'failed', index, storyboardId, error: error instanceof AIError ? error : new AIError('UNKNOWN', error instanceof Error ? error.message : String(error)) });
    }
  };

  // Pemanasan cache: adegan pertama sendirian, sisanya paralel.
  if (specs.length > 0) await runOne(0);
  let cursor = 1;
  const worker = async () => {
    while (!signal?.aborted && cursor < specs.length) await runOne(cursor++);
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(0, specs.length - 1)) }, worker));

  const filled = specs.map((spec, index): AnimateOutcome => outcomes[index] ?? { status: 'cancelled', index, storyboardId: spec.storyboardId });
  for (const o of filled) if (o.status === 'cancelled' && outcomes[o.index] === undefined) callbacks.onSceneDone?.(o);
  const usage = filled.reduce<Usage>((sum, o) => (o.status === 'ok' || o.status === 'invalid' ? addUsage(sum, o.usage) : sum), { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
  return { outcomes: filled, usage, cancelled: filled.some((o) => o.status === 'cancelled') };
}
