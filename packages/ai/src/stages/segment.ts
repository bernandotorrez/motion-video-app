import { LAYOUT_HINTS } from '@gerak/scene-spec';
import { z } from 'zod';
import { claudeModelsFor, defaultModelsFor, type QualityMode } from '../models';
import { AIError } from '../providers/errors';
import type { LLMProvider, StructuredRequest, Usage } from '../providers/types';
import { buildSegmentPrompt, wordsPerSecond, type SegmentPromptInput } from '../prompts/build';
import { countWords, type StoryboardSceneDraftData } from './plan';

/**
 * Stage 1b — SEGMENT (naskah sendiri). Narasi pengguna TIDAK PERNAH melewati model sebagai teks keluaran: naskah
 * dipecah per kalimat di kode, model hanya memilih rentang kalimat per adegan, dan narasi tiap adegan diambil dengan
 * mengiris naskah asli. Dengan begitu "narasi asli tidak diubah (hanya dipecah)" terjamin secara konstruksi.
 */
export interface Sentence {
  /** Teks kalimat persis seperti di naskah (tanpa spasi pinggir). */
  text: string;
  /** Offset karakter mulai (inklusif) dan akhir (eksklusif) di naskah asli. */
  start: number;
  end: number;
}

/** Pemecah kalimat (Intl.Segmenter bila tersedia, jatuh ke regex); paragraf kosong tidak menjadi kalimat. */
export function splitSentences(script: string, locale = 'id'): Sentence[] {
  const out: Sentence[] = [];
  const push = (raw: string, offset: number) => {
    const lead = raw.length - raw.trimStart().length;
    const text = raw.trim();
    if (text && /[\p{L}\p{N}]/u.test(text)) out.push({ text, start: offset + lead, end: offset + lead + text.length });
  };
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    for (const seg of new Intl.Segmenter(locale, { granularity: 'sentence' }).segment(script)) push(seg.segment, seg.index);
  } else {
    const re = /[^.!?…\n]+(?:[.!?…]+|\n|$)/g;
    for (const m of script.matchAll(re)) push(m[0], m.index);
  }
  return out;
}

export const SegmentScene = z.object({
  title: z.string().min(1).max(80),
  firstSentence: z.number().int().min(1),
  lastSentence: z.number().int().min(1),
  onScreenText: z.string().max(300).optional(),
  visualIntent: z.string().min(1).max(1000),
  layoutHint: z.enum(LAYOUT_HINTS).optional(),
});
export const SegmentOutput = z.object({
  title: z.string().min(1).max(120),
  logline: z.string().max(400),
  scenes: z.array(SegmentScene).min(1).max(200),
  musicMood: z.string().max(80),
  voiceStyle: z.string().max(120),
});
export type SegmentOutputData = z.infer<typeof SegmentOutput>;

export type SegmentWarning =
  | { code: 'RANGES_NORMALIZED'; detail: 'gap' | 'overlap' | 'start' | 'end' }
  | { code: 'SCENE_COUNT_OUT_OF_RANGE'; count: number; min: number; max: number };

export interface SegmentInput {
  /** Naskah mentah pengguna. */
  script: string;
  canvas: SegmentPromptInput['canvas'];
  audience: string;
  language: string;
  theme: SegmentPromptInput['theme'];
  mode?: QualityMode;
  /** Menimpa model (settings.ai.models.plan / profil kustom). */
  model?: string;
}

export const SEGMENT_MAX_TOKENS = 8000;

export function segmentRequest(input: SegmentInput, sentences: readonly Sentence[] = splitSentences(input.script, input.language)): StructuredRequest<SegmentOutputData> {
  const prompt = buildSegmentPrompt({ sentences: sentences.map((s) => s.text), canvas: input.canvas, audience: input.audience, language: input.language, theme: input.theme });
  return {
    model: input.model ?? claudeModelsFor(input.mode ?? 'balanced').plan,
    system: prompt.system,
    messages: prompt.messages,
    maxTokens: SEGMENT_MAX_TOKENS,
    effort: 'low',
    schema: SegmentOutput,
    schemaName: 'SegmentOutput',
  };
}

export interface Range {
  first: number;
  last: number;
}

/**
 * Memaksa rentang kalimat menjadi partisi yang rapi atas 1..N: urut, tanpa celah, tanpa tumpang tindih. Model kadang
 * meleset satu kalimat; daripada gagal, celah ditambahkan ke adegan sebelumnya dan tumpang tindih dipotong, lalu
 * dilaporkan sebagai peringatan. Mengembalikan `undefined` bila tidak bisa diselamatkan (mis. rentang terbalik semua).
 */
export function normalizeRanges(raw: readonly Range[], total: number): { ranges: Range[]; warnings: SegmentWarning[] } | undefined {
  if (raw.length === 0 || total === 0) return undefined;
  const warnings: SegmentWarning[] = [];
  const note = (detail: 'gap' | 'overlap' | 'start' | 'end') => {
    if (!warnings.some((w) => w.code === 'RANGES_NORMALIZED' && w.detail === detail)) warnings.push({ code: 'RANGES_NORMALIZED', detail });
  };
  const sorted = raw.map((r) => ({ first: r.first, last: Math.max(r.first, r.last) })).sort((a, b) => a.first - b.first);
  const out: Range[] = [];
  for (const r of sorted) {
    const prev = out.at(-1);
    let first = Math.min(Math.max(1, r.first), total);
    let last = Math.min(r.last, total);
    if (!prev) {
      if (first !== 1) note('start');
      first = 1;
    } else if (first > prev.last + 1) {
      note('gap');
      prev.last = first - 1;
    } else if (first <= prev.last) {
      note('overlap');
      first = prev.last + 1;
      if (first > total) continue;
      last = Math.max(last, first);
    }
    out.push({ first, last });
  }
  const tail = out.at(-1);
  if (!tail) return undefined;
  if (tail.last !== total) {
    note('end');
    tail.last = total;
  }
  // Rentang yang kehabisan kalimat setelah pemotongan dibuang.
  const clean = out.filter((r) => r.first <= r.last);
  return clean.length > 0 ? { ranges: clean, warnings } : undefined;
}

export interface SegmentResult {
  title: string;
  logline: string;
  musicMood: string;
  voiceStyle: string;
  /** Adegan siap pakai: `narration` adalah irisan naskah asli. */
  scenes: StoryboardSceneDraftData[];
  usage: Usage;
  warnings: SegmentWarning[];
}

/** Durasi target dari jumlah kata (kecepatan narasi bahasa/audiens) + jeda napas, dibulatkan 0,5 dtk, minimum 2 dtk. */
export function durationForWords(words: number, language: string, audience: string): number {
  const sec = words / wordsPerSecond(language, audience) + 0.4;
  return Math.max(2, Math.round(sec * 2) / 2);
}

export async function segment(provider: LLMProvider, input: SegmentInput, signal?: AbortSignal): Promise<SegmentResult> {
  const sentences = splitSentences(input.script, input.language);
  if (sentences.length === 0) throw new AIError('BAD_REQUEST', 'Naskah kosong');

  const model = input.model ?? defaultModelsFor(provider.id, input.mode ?? 'balanced').plan;
  const result = await provider.structured(segmentRequest({ ...input, model }, sentences), signal);
  if (result.stopReason === 'max_tokens') throw new AIError('OUTPUT_TRUNCATED', 'Pemecahan naskah terpotong');
  const parsed = SegmentOutput.safeParse(result.data);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    throw new AIError('INVALID_OUTPUT', `Hasil pemecahan tidak sesuai skema: ${issues}`);
  }
  const out = parsed.data;

  const fixed = normalizeRanges(out.scenes.map((s) => ({ first: s.firstSentence, last: s.lastSentence })), sentences.length);
  if (!fixed) throw new AIError('INVALID_OUTPUT', 'Rentang kalimat adegan tidak dapat dipakai');
  // Normalisasi bisa membuang adegan (kehabisan kalimat): petakan kembali lewat `first` yang unik.
  const byFirst = new Map(out.scenes.map((s) => [s.firstSentence, s]));
  const warnings: SegmentWarning[] = [...fixed.warnings];

  const scenes: StoryboardSceneDraftData[] = fixed.ranges.map((r, i) => {
    const meta = byFirst.get(r.first) ?? out.scenes[Math.min(i, out.scenes.length - 1)]!;
    const narration = input.script.slice(sentences[r.first - 1]!.start, sentences[r.last - 1]!.end);
    return {
      title: meta.title,
      narration,
      ...(meta.onScreenText ? { onScreenText: meta.onScreenText } : {}),
      visualIntent: meta.visualIntent,
      ...(meta.layoutHint ? { layoutHint: meta.layoutHint } : {}),
      targetDurationSec: durationForWords(countWords(narration), input.language, input.audience),
    };
  });

  const words = countWords(input.script);
  const target = Math.max(1, Math.round(words / 20));
  const min = Math.max(2, target - 1);
  const max = Math.max(3, target + 1);
  if (scenes.length < min || scenes.length > max) warnings.push({ code: 'SCENE_COUNT_OUT_OF_RANGE', count: scenes.length, min, max });

  return { title: out.title, logline: out.logline, musicMood: out.musicMood, voiceStyle: out.voiceStyle, scenes, usage: result.usage, warnings };
}
