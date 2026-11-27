import { fallbackScene, makeIssue, secToFrames, type Issue, type SceneData, type StoryboardSceneData } from '@gerak/scene-spec';
import { LLMScene } from '@gerak/scene-spec';
import { claudeModelsFor, defaultModelsFor, type QualityMode } from '../models';
import { AIError } from '../providers/errors';
import type { LLMProvider, StructuredRequest, Usage } from '../providers/types';
import { buildRepairPrompt } from '../prompts/build';
import {
  addUsage,
  ANIMATE_MAX_TOKENS,
  animate,
  assembleScene,
  scenePromptFor,
  type AnimateCallbacks,
  type AnimateInput,
  type AnimateSceneSpec,
  type InvalidBody,
} from './animate';
import { applyCodeSmoke, replaceCodeWithIllustration, sceneHasCode, withWarning } from './codeSmoke';

/** docs/04 Stage 4: maksimal 2 putaran perbaikan sebelum adegan cadangan. */
export const MAX_REPAIR_ROUNDS = 2;

interface Base {
  index: number;
  storyboardId: string;
}

/** Hasil akhir satu adegan setelah ANIMATE + REPAIR. `status` sejajar dengan status adegan storyboard. */
export type SceneResult =
  | (Base & { status: 'ready'; scene: SceneData; /** 0 = benar di percobaan pertama. */ repairRounds: number; warnings: Issue[]; usage: Usage })
  | (Base & {
      /** Adegan cadangan (`fallbackScene`); UI menampilkan tombol "Coba lagi". */
      status: 'error';
      scene: SceneData;
      repairRounds: number;
      reason: 'invalid-output' | 'provider-error';
      error?: AIError;
      issues?: Issue[];
      usage: Usage;
    })
  | (Base & { status: 'cancelled'; usage: Usage });

interface RepairArgs {
  input: AnimateInput;
  spec: AnimateSceneSpec;
  index: number;
  invalid: InvalidBody;
  maxRounds?: number;
  signal?: AbortSignal;
  onRound?: (round: number) => void;
}

/** Permintaan terstruktur satu putaran repair (dipakai juga oleh pembuat fixture). */
export function repairRequest(args: { prompt: ReturnType<typeof buildRepairPrompt>; mode?: QualityMode; model?: string }): StructuredRequest<unknown> {
  return {
    model: args.model ?? claudeModelsFor(args.mode ?? 'balanced').scene,
    system: args.prompt.system,
    messages: args.prompt.messages,
    maxTokens: ANIMATE_MAX_TOKENS,
    effort: 'low',
    schema: LLMScene,
    schemaName: 'LLMScene',
  };
}

const framesFor = (sb: StoryboardSceneData, spec: AnimateSceneSpec, fps: number) => spec.durationInFrames ?? secToFrames(sb.targetDurationSec, fps);

export function fallbackFor(input: AnimateInput, spec: AnimateSceneSpec, sceneId?: string): SceneData {
  const sb = input.project.storyboard.find((s) => s.id === spec.storyboardId);
  if (!sb) throw new AIError('BAD_REQUEST', `Adegan storyboard "${spec.storyboardId}" tidak ada di proyek`);
  const fps = input.project.settings.fps;
  return fallbackScene(sb, { fps, durationInFrames: framesFor(sb, spec, fps), ...(sceneId ? { sceneId } : {}) });
}

/**
 * Stage 4 — REPAIR untuk SATU adegan yang keluarannya tidak valid. Tiap putaran mengirim jawaban yang ditolak +
 * daftar masalah; hasilnya divalidasi lagi dengan jalur yang sama seperti ANIMATE. Setelah `maxRounds` (bawaan 2)
 * tetap gagal → `fallbackScene` dengan status `error`. Error penyedia di tengah repair juga berujung adegan cadangan
 * (alasan `provider-error`); pembatalan menghasilkan `cancelled` tanpa adegan.
 */
export async function repairScene(provider: LLMProvider, args: RepairArgs): Promise<SceneResult> {
  const { input, spec, index, signal } = args;
  const maxRounds = args.maxRounds ?? MAX_REPAIR_ROUNDS;
  const base: Base = { index, storyboardId: spec.storyboardId };
  let current = args.invalid;
  let usage: Usage = { ...args.invalid.usage };
  const now = input.now ?? (() => new Date());

  const { prompt, storyboard, frames } = await scenePromptFor(input, [spec], 0);
  for (let round = 1; round <= maxRounds; round++) {
    if (signal?.aborted) return { ...base, status: 'cancelled', usage };
    args.onRound?.(round);
    const built = buildRepairPrompt({
      scene: prompt,
      previous: { rawText: current.rawText, truncated: current.truncated, notJson: current.raw === undefined },
      issues: current.issues,
      round,
      maxRounds,
    });
    const model = input.model ?? defaultModelsFor(provider.id, input.mode ?? 'balanced').scene;
    const request = repairRequest({ prompt: built, ...(input.mode ? { mode: input.mode } : {}), model });
    let result;
    try {
      result = await provider.structured(request, signal);
    } catch (error) {
      if (signal?.aborted || (error instanceof AIError && error.code === 'CANCELLED')) return { ...base, status: 'cancelled', usage };
      const err = error instanceof AIError ? error : new AIError('UNKNOWN', error instanceof Error ? error.message : String(error));
      return { ...base, status: 'error', scene: fallbackFor(input, spec, current.sceneId), repairRounds: round - 1, reason: 'provider-error', error: err, usage };
    }
    usage = addUsage(usage, result.usage);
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
      sceneId: current.sceneId,
      now: now(),
      ...(input.allowCode ? { allowCode: true } : {}),
    });
    if (assembled.status === 'ok') return { ...base, status: 'ready', scene: assembled.scene, repairRounds: round, warnings: assembled.warnings, usage };
    current = assembled;
  }
  return { ...base, status: 'error', scene: fallbackFor(input, spec, current.sceneId), repairRounds: maxRounds, reason: 'invalid-output', issues: current.issues, usage };
}

export interface GenerateScenesInput extends AnimateInput {
  maxRepairRounds?: number;
}

export interface GenerateScenesCallbacks extends AnimateCallbacks {
  /** Hasil AKHIR satu adegan (ready/error/cancelled), tepat sekali per adegan. */
  onSceneResult?: (result: SceneResult) => void;
  onRepairRound?: (index: number, round: number) => void;
}

export interface GenerateScenesResult {
  /** Berurutan menurut permintaan. */
  results: SceneResult[];
  usage: Usage;
  cancelled: boolean;
}

/**
 * ANIMATE paralel → REPAIR untuk yang tidak valid (paralel, batas konkurensi sama) → cadangan bila tetap gagal.
 * Adegan yang gagal di tingkat penyedia (auth, kuota, jaringan) juga mendapat adegan cadangan berstatus `error`, sehingga
 * proyek selalu utuh dan pengguna cukup menekan "Coba lagi" pada adegan itu.
 */
export async function generateScenes(provider: LLMProvider, input: GenerateScenesInput, callbacks: GenerateScenesCallbacks = {}): Promise<GenerateScenesResult> {
  const specs: readonly AnimateSceneSpec[] =
    input.scenes ?? [...input.project.storyboard].sort((a, b) => a.order - b.order).map((s) => ({ storyboardId: s.id }));
  const results = new Array<SceneResult | undefined>(specs.length);
  const emit = (r: SceneResult) => {
    results[r.index] = r;
    callbacks.onSceneResult?.(r);
  };

  const queue: (() => Promise<void>)[] = [];
  const fps = input.project.settings.fps;
  /**
   * Uji asap runtime elemen code: gagal → SATU putaran REPAIR khusus (di luar anggaran REPAIR skema) dengan pesan galat
   * runtime; gagal lagi → elemen diganti ilustrasi `request` dan adegan tetap jadi (spec custom-code-scene §5.4).
   */
  const smoke = async (r: SceneResult): Promise<SceneResult> => {
    if (r.status !== 'ready' || !input.codeSmoke || !sceneHasCode(r.scene)) return r;
    const first = await applyCodeSmoke(r.scene, input.codeSmoke, fps);
    if (!first.failure) return r;
    const f = first.failure;
    const spec = specs[r.index]!;
    const issue = makeIssue({}, 'error', 'code-runtime', `/elements/@${f.elementId}/source`, `Elemen code gagal saat dijalankan (${f.phase}): ${f.message}. Perbaiki kodenya; ingat draw dipanggil ulang tiap frame tanpa state.`);
    const repaired = await repairScene(provider, {
      input, spec, index: r.index, maxRounds: 1, ...(callbacks.signal ? { signal: callbacks.signal } : {}),
      invalid: { status: 'invalid', sceneId: r.scene.id, raw: r.scene, rawText: JSON.stringify(r.scene), issues: [issue], usage: { input: 0, output: 0 }, model: '', truncated: false },
    });
    const usage = addUsage(r.usage, repaired.usage);
    if (repaired.status === 'ready' && !(await applyCodeSmoke(repaired.scene, input.codeSmoke, fps)).failure) return { ...repaired, repairRounds: r.repairRounds + 1, usage };
    const scene = withWarning(replaceCodeWithIllustration(r.scene, f.elementId), `code: elemen kode animasi diganti ilustrasi karena gagal dijalankan (${f.phase}: ${f.message.slice(0, 160)})`);
    return { ...r, scene, usage };
  };

  const animated = await animate(provider, { ...input, scenes: specs }, {
    ...(callbacks.signal ? { signal: callbacks.signal } : {}),
    ...(callbacks.onSceneStart ? { onSceneStart: callbacks.onSceneStart } : {}),
    onSceneDone: (o) => {
      callbacks.onSceneDone?.(o);
      if (o.status !== 'ok') return;
      const ready: SceneResult = { index: o.index, storyboardId: o.storyboardId, status: 'ready', scene: o.scene, repairRounds: 0, warnings: o.warnings, usage: o.usage };
      if (input.codeSmoke && sceneHasCode(o.scene)) queue.push(async () => emit(await smoke(ready)));
      else emit(ready);
    },
  });

  for (const o of animated.outcomes) {
    const spec = specs[o.index]!;
    const base = { index: o.index, storyboardId: o.storyboardId };
    if (o.status === 'invalid') {
      queue.push(async () => {
        emit(await smoke(await repairScene(provider, { input, spec, index: o.index, invalid: o, ...(input.maxRepairRounds !== undefined ? { maxRounds: input.maxRepairRounds } : {}), ...(callbacks.signal ? { signal: callbacks.signal } : {}), onRound: (round) => callbacks.onRepairRound?.(o.index, round) })));
      });
    } else if (o.status === 'failed') {
      queue.push(async () => emit({ ...base, status: 'error', scene: fallbackFor(input, spec), repairRounds: 0, reason: 'provider-error', error: o.error, usage: { input: 0, output: 0 } }));
    } else if (o.status === 'cancelled') {
      queue.push(async () => emit({ ...base, status: 'cancelled', usage: { input: 0, output: 0 } }));
    }
  }
  const concurrency = Math.min(8, Math.max(1, Math.floor(input.concurrency ?? 4)));
  let cursor = 0;
  const worker = async () => {
    while (cursor < queue.length) await queue[cursor++]!();
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));

  const final = results.map((r, i) => r ?? ({ index: i, storyboardId: specs[i]!.storyboardId, status: 'cancelled', usage: { input: 0, output: 0 } } as SceneResult));
  const usage = final.reduce<Usage>((sum, r) => addUsage(sum, r.usage), { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
  return { results: final, usage, cancelled: final.some((r) => r.status === 'cancelled') };
}
