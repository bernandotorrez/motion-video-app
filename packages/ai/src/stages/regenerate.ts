import { claudeModelsFor, defaultModelsFor, type QualityMode } from '../models';
import { AIError } from '../providers/errors';
import type { LLMProvider, StructuredRequest, Usage } from '../providers/types';
import { buildRegenPrompt, wordsPerSecond, type RegenPromptInput } from '../prompts/build';
import { countWords, StoryboardSceneDraft, type StoryboardSceneDraftData } from './plan';

export const REGEN_MAX_TOKENS = 3000;

export interface RegenerateInput extends RegenPromptInput {
  mode?: QualityMode;
  /** Menimpa model (settings.ai.models.plan). */
  model?: string;
}

export type RegenerateWarning = { code: 'NARRATION_TOO_LONG'; words: number; maxWords: number; durationSec: number };

export interface RegenerateResult {
  scene: StoryboardSceneDraftData;
  usage: Usage;
  warnings: RegenerateWarning[];
}

/** Permintaan terstruktur (dipakai juga oleh pembuat fixture agar hash rekaman sama dengan permintaan nyata). */
export function regenerateRequest(input: RegenerateInput): StructuredRequest<StoryboardSceneDraftData> {
  const prompt = buildRegenPrompt(input);
  return {
    model: input.model ?? claudeModelsFor(input.mode ?? 'balanced').plan,
    system: prompt.system,
    messages: prompt.messages,
    maxTokens: REGEN_MAX_TOKENS,
    effort: 'low',
    schema: StoryboardSceneDraft,
    schemaName: 'StoryboardSceneDraft',
  };
}

/**
 * Menulis ulang SATU adegan storyboard. Hasil divalidasi ketat; keluaran tak valid/terpotong → `AIError`
 * (tanpa REPAIR: murah diulang oleh pengguna). Durasi dijepit ±2 dtk dari durasi semula agar total video tidak melenceng.
 */
export async function regenerateScene(provider: LLMProvider, input: RegenerateInput, signal?: AbortSignal): Promise<RegenerateResult> {
  const current = input.scenes[input.index];
  if (!current) throw new AIError('BAD_REQUEST', 'Adegan yang akan ditulis ulang tidak ada');
  const model = input.model ?? defaultModelsFor(provider.id, input.mode ?? 'balanced').plan;
  const result = await provider.structured(regenerateRequest({ ...input, model }), signal);
  if (result.stopReason === 'max_tokens') throw new AIError('OUTPUT_TRUNCATED', 'Adegan terpotong sebelum selesai');
  const parsed = StoryboardSceneDraft.safeParse(result.data);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    throw new AIError('INVALID_OUTPUT', `Adegan tidak sesuai skema: ${issues}`);
  }
  const duration = Math.min(current.targetDurationSec + 2, Math.max(Math.max(1, current.targetDurationSec - 2), parsed.data.targetDurationSec));
  const scene = { ...parsed.data, targetDurationSec: duration };
  const words = countWords(scene.narration);
  const maxWords = Math.ceil(duration * wordsPerSecond(input.language, input.audience) * 1.15);
  return { scene, usage: result.usage, warnings: words > maxWords ? [{ code: 'NARRATION_TOO_LONG', words, maxWords, durationSec: duration }] : [] };
}
