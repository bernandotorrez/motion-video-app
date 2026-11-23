import { LAYOUT_HINTS, newId, type StoryboardSceneData } from '@gerak/scene-spec';
import { z } from 'zod';
import { claudeModelsFor, defaultModelsFor, type QualityMode } from '../models';
import { AIError } from '../providers/errors';
import type { LLMProvider, StructuredRequest, Usage } from '../providers/types';
import { buildPlanPrompt, wordsPerSecond, sceneCountRange, type PlanPromptInput } from '../prompts/build';
import { ArrayItemExtractor } from './partialJson';

/** Satu adegan hasil perencanaan sebelum diberi id/urutan/status. */
export const StoryboardSceneDraft = z.object({
  title: z.string().min(1).max(80),
  narration: z.string().max(3000),
  onScreenText: z.string().max(300).optional(),
  visualIntent: z.string().min(1).max(1000),
  layoutHint: z.enum(LAYOUT_HINTS).optional(),
  targetDurationSec: z.number().min(1).max(120),
});
export type StoryboardSceneDraftData = z.infer<typeof StoryboardSceneDraft>;

/** Keluaran Stage 1 (docs/04). Batas ada di `description` untuk structured output; validasi penuh oleh Zod ini. */
export const PlanOutput = z.object({
  title: z.string().min(1).max(120),
  logline: z.string().max(400),
  scenes: z.array(StoryboardSceneDraft).min(1).max(200),
  musicMood: z.string().max(80),
  voiceStyle: z.string().max(120),
});
export type PlanOutputData = z.infer<typeof PlanOutput>;

export type PlanWarning =
  | { code: 'NARRATION_TOO_LONG'; sceneIndex: number; words: number; maxWords: number; durationSec: number }
  | { code: 'SCENE_COUNT_OUT_OF_RANGE'; count: number; min: number; max: number }
  | { code: 'TOTAL_DURATION_OFF'; totalSec: number; targetSec: number }
  | { code: 'LAYOUT_REPEATED'; sceneIndex: number; layoutHint: string };

export interface PlanInput extends PlanPromptInput {
  mode?: QualityMode;
  /** Menimpa model tahap perencanaan (settings.ai.models.plan / profil kustom). */
  model?: string;
}

export interface PlanCallbacks {
  /** Dipanggil begitu SATU adegan selesai di-parse dari aliran (kartu storyboard muncul satu per satu). */
  onScene?: (index: number, scene: StoryboardSceneDraftData) => void;
  signal?: AbortSignal;
}

export interface PlanResult {
  output: PlanOutputData;
  usage: Usage;
  warnings: PlanWarning[];
}

export const PLAN_MAX_TOKENS = 8000;

export function countWords(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Permintaan terstruktur Stage PLAN. Dipakai juga oleh pembuat fixture agar hash rekaman selalu sama dengan permintaan nyata. */
export function planRequest(input: PlanInput): StructuredRequest<PlanOutputData> {
  const prompt = buildPlanPrompt(input);
  return {
    model: input.model ?? claudeModelsFor(input.mode ?? 'balanced').plan,
    system: prompt.system,
    messages: prompt.messages,
    maxTokens: PLAN_MAX_TOKENS,
    effort: 'medium',
    schema: PlanOutput,
    schemaName: 'PlanOutput',
  };
}

/** Aturan docs/04 §Stage 1 yang bisa diperiksa tanpa LLM; hasilnya peringatan (bukan kegagalan). */
export function checkPlan(output: PlanOutputData, input: Pick<PlanPromptInput, 'durationSec' | 'language' | 'audience'>): PlanWarning[] {
  const warnings: PlanWarning[] = [];
  const wps = wordsPerSecond(input.language, input.audience);
  output.scenes.forEach((scene, sceneIndex) => {
    const words = countWords(scene.narration);
    const maxWords = Math.ceil(scene.targetDurationSec * wps * 1.15);
    if (words > maxWords) warnings.push({ code: 'NARRATION_TOO_LONG', sceneIndex, words, maxWords, durationSec: scene.targetDurationSec });
    const prev = output.scenes[sceneIndex - 1];
    const prev2 = output.scenes[sceneIndex - 2];
    if (scene.layoutHint && prev?.layoutHint === scene.layoutHint && prev2?.layoutHint === scene.layoutHint) {
      warnings.push({ code: 'LAYOUT_REPEATED', sceneIndex, layoutHint: scene.layoutHint });
    }
  });
  const { min, max } = sceneCountRange(input.durationSec);
  if (output.scenes.length < min || output.scenes.length > max) warnings.push({ code: 'SCENE_COUNT_OUT_OF_RANGE', count: output.scenes.length, min, max });
  const totalSec = output.scenes.reduce((n, s) => n + s.targetDurationSec, 0);
  if (Math.abs(totalSec - input.durationSec) > input.durationSec * 0.2) warnings.push({ code: 'TOTAL_DURATION_OFF', totalSec: Math.round(totalSec * 10) / 10, targetSec: input.durationSec });
  return warnings;
}

/**
 * Stage 1 — PLAN. Mengalirkan keluaran terstruktur dari penyedia, memanggil `onScene` untuk tiap adegan yang selesai
 * (parser JSON parsial), lalu memvalidasi seluruh hasil. Hasil tak valid → `INVALID_OUTPUT` (tanpa REPAIR: PLAN murah
 * diulang; pengguna melihat pesan jelas).
 */
export async function plan(provider: LLMProvider, input: PlanInput, callbacks: PlanCallbacks = {}): Promise<PlanResult> {
  const model = input.model ?? defaultModelsFor(provider.id, input.mode ?? 'balanced').plan;
  const extractor = new ArrayItemExtractor('scenes');
  let text = '';
  let usage: Usage | undefined;
  let stopReason = '';
  let emitted = 0;

  for await (const chunk of provider.streamStructured(planRequest({ ...input, model }), callbacks.signal)) {
    if (chunk.type === 'done') {
      usage = chunk.usage;
      stopReason = chunk.stopReason;
      continue;
    }
    text += chunk.text;
    for (const raw of extractor.push(chunk.text)) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue; // dikembalikan oleh validasi akhir
      }
      const scene = StoryboardSceneDraft.safeParse(parsed);
      // Adegan yang belum valid tidak ditampilkan; validasi akhir yang memutuskan nasib seluruh rencana.
      if (scene.success) callbacks.onScene?.(emitted, scene.data);
      emitted += 1;
    }
  }

  if (stopReason === 'max_tokens') throw new AIError('OUTPUT_TRUNCATED', 'Rencana terpotong sebelum selesai');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new AIError('INVALID_OUTPUT', 'Keluaran rencana bukan JSON yang valid');
  }
  const parsed = PlanOutput.safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    throw new AIError('INVALID_OUTPUT', `Rencana tidak sesuai skema: ${issues}`);
  }
  return { output: parsed.data, usage: usage ?? { input: 0, output: 0 }, warnings: checkPlan(parsed.data, input) };
}

/** Draft → adegan storyboard (id acak, urutan, status `draft`). Durasi dijepit ke batas skema. */
export function toStoryboard(drafts: readonly StoryboardSceneDraftData[], makeId: () => string = newId): StoryboardSceneData[] {
  return drafts.map((d, order) => ({
    id: makeId(),
    order,
    title: d.title,
    narration: d.narration,
    ...(d.onScreenText ? { onScreenText: d.onScreenText } : {}),
    visualIntent: d.visualIntent,
    ...(d.layoutHint ? { layoutHint: d.layoutHint } : {}),
    targetDurationSec: Math.min(120, Math.max(1, d.targetDurationSec)),
    status: 'draft' as const,
  }));
}
