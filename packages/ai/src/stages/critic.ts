import { z } from 'zod';
import {
  applyIdPatch,
  motionScore,
  type PatchOp,
  type ProjectDocumentData,
  type SceneData,
  type ValidationContext,
} from '@gerak/scene-spec';
import { autoFixDocument } from '../lint/autofix';
import { claudeModelsFor, defaultModelsFor, type QualityMode } from '../models';
import { promptThemeOf } from '../pipeline';
import { buildCriticPrompt } from '../prompts/build';
import type { PromptTheme } from '../prompts/types';
import { AIError } from '../providers/errors';
import type { LLMProvider, StructuredRequest, Usage } from '../providers/types';
import { decodePatch, JsonPatchOp } from './patchOps';

export const CRITIC_MODES = ['off', 'fast', 'full'] as const;
export type CriticMode = (typeof CRITIC_MODES)[number];

/** docs/10 §10: 3 frame kunci (25%, 60%, 95%), PNG selebar 540 px, skor < 3,5 → 1 putaran patch. */
export const CRITIC_FRAME_PCTS = [0.25, 0.6, 0.95] as const;
export const CRITIC_FRAME_LABELS = ['25%', '60%', '95%'] as const;
export const CRITIC_FRAME_WIDTH = 540;
export const CRITIC_PASS_SCORE = 3.5;
export const CRITIC_MAX_TOKENS = 4096;

export const CriticScoresSchema = z.strictObject({
  composition: z.number(),
  depth: z.number(),
  readability: z.number(),
  themeFit: z.number(),
  polish: z.number(),
});
export type CriticScores = z.infer<typeof CriticScoresSchema>;

export const CriticReasonsSchema = z.strictObject({
  composition: z.string(),
  depth: z.string(),
  readability: z.string(),
  themeFit: z.string(),
  polish: z.string(),
});

export const CriticOutput = z.strictObject({
  scores: CriticScoresSchema,
  reasons: CriticReasonsSchema,
  verdict: z.enum(['pass', 'improve']),
  issues: z.array(z.string()),
  patch: z.array(JsonPatchOp),
});
export type CriticOutputData = z.infer<typeof CriticOutput>;

/** Merender daftar nomor frame sebuah dokumen satu-adegan menjadi PNG (base64 atau byte buffer) pada lebar `width` px. */
export type CriticRenderFramesFn = (
  doc: ProjectDocumentData,
  frames: readonly number[],
  width: number,
  signal?: AbortSignal,
) => Promise<readonly (Uint8Array | string)[]>;

export interface EvaluateSceneInput {
  scene: SceneData;
  theme: PromptTheme;
  framesPngBase64: readonly string[];
  mode?: QualityMode | undefined;
  model?: string | undefined;
  /** fps proyek untuk skor gerak (default 30). */
  fps?: number | undefined;
}

export interface EvaluateSceneResult {
  output: CriticOutputData;
  /** Rata-rata 5 kriteria visual dari model (dasar keputusan patch/revert). */
  avgScore: number;
  /** Skor gerak 1..5 dari JSON adegan (model hanya melihat 3 frame diam, jadi gerak dinilai terpisah). */
  motionScore: number;
  usage: Usage;
}

export interface CriticSceneInput {
  project: ProjectDocumentData;
  sceneId: string;
  theme?: PromptTheme | undefined;
  renderFrames: CriticRenderFramesFn;
  quality?: QualityMode | undefined;
  criticMode: Exclude<CriticMode, 'off'>;
  model?: string | undefined;
  validation?: ValidationContext | undefined;
}

export interface CriticSceneResult {
  sceneId: string;
  scene: SceneData;
  scoreBefore: number;
  scoreAfter: number;
  /** Skor gerak 1..5 adegan akhir (dari JSON: ritme momen + gerak berkelanjutan, docs/10 §8). */
  motionScore: number;
  patched: boolean;
  reverted: boolean;
  issues: string[];
  opsApplied: PatchOp[];
  usage: Usage;
  warning?: string | undefined;
}

export interface RunCriticInput {
  project: ProjectDocumentData;
  sceneIds?: readonly string[] | undefined;
  theme?: PromptTheme | undefined;
  renderFrames: CriticRenderFramesFn;
  quality?: QualityMode | undefined;
  criticMode: CriticMode;
  model?: string | undefined;
  validation?: ValidationContext | undefined;
}

export interface RunCriticResult {
  project: ProjectDocumentData;
  results: CriticSceneResult[];
  usage: Usage;
  skippedReason?: string | undefined;
}

const clampScore = (n: number) => Math.min(5, Math.max(1, Number.isFinite(n) ? n : 1));

export function averageCriticScore(scores: CriticScores): number {
  const sum =
    clampScore(scores.composition) +
    clampScore(scores.depth) +
    clampScore(scores.readability) +
    clampScore(scores.themeFit) +
    clampScore(scores.polish);
  return Math.round((sum / 5) * 100) / 100;
}

/** Mengubah durasi frame adegan menjadi 3 nomor frame di 25%, 60%, dan 95%. */
export function criticFrameNumbers(durationInFrames: number): [number, number, number] {
  const last = Math.max(0, Math.round(durationInFrames) - 1);
  return [Math.round(last * CRITIC_FRAME_PCTS[0]), Math.round(last * CRITIC_FRAME_PCTS[1]), Math.round(last * CRITIC_FRAME_PCTS[2])];
}

/** Ringkasan stabil satu adegan (tanpa id proyek / timestamp agar cache & replay deterministik). */
export function criticSceneOutline(scene: SceneData): string {
  return JSON.stringify({
    id: scene.id,
    name: scene.name,
    recipe: scene.recipe,
    durationInFrames: scene.durationInFrames,
    background: scene.background,
    ...(scene.camera ? { camera: scene.camera } : {}),
    ...(scene.ambient.length > 0 ? { ambient: scene.ambient } : {}),
    elements: scene.elements,
  });
}

const toBase64 = (raw: Uint8Array | string): string =>
  typeof raw === 'string' ? raw : Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength).toString('base64');

const addUsage = (a: Usage, b: Usage): Usage => ({
  input: a.input + b.input,
  output: a.output + b.output,
  ...((a.cacheRead ?? 0) + (b.cacheRead ?? 0) > 0 ? { cacheRead: (a.cacheRead ?? 0) + (b.cacheRead ?? 0) } : {}),
  ...((a.cacheWrite ?? 0) + (b.cacheWrite ?? 0) > 0 ? { cacheWrite: (a.cacheWrite ?? 0) + (b.cacheWrite ?? 0) } : {}),
});

/** Membangun permintaan structured CRITIC (dipakai `evaluateScene` dan pembuat fixture). */
export function criticRequest(input: EvaluateSceneInput): StructuredRequest<CriticOutputData> {
  if (input.framesPngBase64.length !== 3) {
    throw new RangeError(`Stage CRITIC memerlukan tepat 3 frame PNG, diterima ${input.framesPngBase64.length}`);
  }
  const frames = CRITIC_FRAME_LABELS.map((pctLabel, i) => ({ pctLabel, pngBase64: input.framesPngBase64[i]! }));
  const prompt = buildCriticPrompt({
    sceneId: input.scene.id,
    theme: input.theme,
    sceneOutline: criticSceneOutline(input.scene),
    frames,
  });
  return {
    model: input.model ?? claudeModelsFor(input.mode ?? 'balanced').scene,
    system: prompt.system,
    messages: prompt.messages,
    maxTokens: CRITIC_MAX_TOKENS,
    effort: 'medium',
    schema: CriticOutput,
    schemaName: 'CriticOutput',
  };
}

/** Memanggil model multimodal sekali untuk menilai 3 keyframe adegan. */
export async function evaluateScene(provider: LLMProvider, input: EvaluateSceneInput, signal?: AbortSignal): Promise<EvaluateSceneResult> {
  const model = input.model ?? defaultModelsFor(provider.id, input.mode ?? 'balanced').scene;
  const res = await provider.structured(criticRequest({ ...input, model }), signal);
  if (res.stopReason === 'refusal') throw new AIError('REFUSAL', 'Model menolak mengevaluasi adegan ini.');
  const parsed = CriticOutput.safeParse(res.data);
  if (!parsed.success) throw new AIError('INVALID_OUTPUT', 'Format keluaran CRITIC tidak sesuai skema.');
  const motion = motionScore(input.scene, input.fps ?? 30);
  return {
    output: parsed.data,
    avgScore: averageCriticScore(parsed.data.scores),
    motionScore: motion,
    usage: res.usage,
  };
}

function docWithSingleScene(project: ProjectDocumentData, scene: SceneData): ProjectDocumentData {
  return {
    ...project,
    scenes: [scene],
  };
}

function allOpsBelongToScene(ops: readonly PatchOp[], sceneId: string): boolean {
  const prefix = `/scenes/@${sceneId}/`;
  return ops.every((op) => {
    if (!op.path.startsWith(prefix) && op.path !== `/scenes/@${sceneId}`) return false;
    if ('from' in op && op.from !== undefined && !op.from.startsWith(prefix)) return false;
    return true;
  });
}

function tryApplyCriticPatch(
  project: ProjectDocumentData,
  sceneId: string,
  rawOps: CriticOutputData['patch'],
  validation?: ValidationContext,
): { ok: true; scene: SceneData; ops: PatchOp[] } | { ok: false; warning: string } {
  const decoded = decodePatch(rawOps);
  if (!decoded.ok) return { ok: false, warning: decoded.message };
  if (decoded.ops.length === 0) return { ok: false, warning: 'Patch CRITIC kosong.' };
  if (!allOpsBelongToScene(decoded.ops, sceneId)) {
    return { ok: false, warning: 'Patch CRITIC menolak operasi di luar adegan sasaran.' };
  }
  const applied = applyIdPatch(project, decoded.ops);
  if (!applied.ok) return { ok: false, warning: `Patch CRITIC gagal diterapkan: ${applied.error.message}` };
  const patchedScene = applied.doc.scenes.find((s) => s.id === sceneId);
  if (!patchedScene) return { ok: false, warning: 'Adegan sasaran hilang setelah patch CRITIC.' };
  const fixed = autoFixDocument(docWithSingleScene(applied.doc, patchedScene), validation);
  return { ok: true, scene: fixed.doc.scenes[0] ?? patchedScene, ops: decoded.ops };
}

/**
 * Mengevaluasi satu adegan via 3 keyframe 540 px; bila rata-rata < 3,5 (atau `verdict === 'improve'`), menerapkan
 * maksimal 1 putaran patch perbaikan. Di mode `full`, mengevaluasi ulang adegan terpatch dan membatalkan patch jika skor turun.
 */
export async function runCriticOnScene(provider: LLMProvider, input: CriticSceneInput, signal?: AbortSignal): Promise<CriticSceneResult> {
  const result = await criticOnScene(provider, input, signal);
  return { ...result, motionScore: motionScore(result.scene, input.project.settings.fps) };
}

async function criticOnScene(provider: LLMProvider, input: CriticSceneInput, signal?: AbortSignal): Promise<Omit<CriticSceneResult, 'motionScore'>> {
  const theme = input.theme ?? promptThemeOf(input.project);
  const originalScene = input.project.scenes.find((s) => s.id === input.sceneId);
  if (!originalScene) throw new RangeError(`Adegan ${input.sceneId} tidak ditemukan di proyek.`);

  const frameNums = criticFrameNumbers(originalScene.durationInFrames);
  const rawBefore = await input.renderFrames(docWithSingleScene(input.project, originalScene), frameNums, CRITIC_FRAME_WIDTH, signal);
  const framesBefore = rawBefore.map(toBase64);

  const initial = await evaluateScene(
    provider,
    { scene: originalScene, theme, framesPngBase64: framesBefore, mode: input.quality, model: input.model, fps: input.project.settings.fps },
    signal,
  );
  let totalUsage = initial.usage;
  const scoreBefore = initial.avgScore;
  const needsImprovement = scoreBefore < CRITIC_PASS_SCORE || initial.output.verdict === 'improve';

  if (!needsImprovement || initial.output.patch.length === 0) {
    return {
      sceneId: originalScene.id,
      scene: originalScene,
      scoreBefore,
      scoreAfter: scoreBefore,
      patched: false,
      reverted: false,
      issues: initial.output.issues,
      opsApplied: [],
      usage: totalUsage,
    };
  }

  const candidate = tryApplyCriticPatch(input.project, originalScene.id, initial.output.patch, input.validation);
  if (!candidate.ok) {
    return {
      sceneId: originalScene.id,
      scene: originalScene,
      scoreBefore,
      scoreAfter: scoreBefore,
      patched: false,
      reverted: false,
      issues: initial.output.issues,
      opsApplied: [],
      usage: totalUsage,
      warning: candidate.warning,
    };
  }

  if (input.criticMode === 'fast') {
    return {
      sceneId: originalScene.id,
      scene: candidate.scene,
      scoreBefore,
      scoreAfter: scoreBefore,
      patched: true,
      reverted: false,
      issues: initial.output.issues,
      opsApplied: candidate.ops,
      usage: totalUsage,
    };
  }

  // Mode Penuh: render ulang adegan terpatch lalu nilai ulang; batalkan patch jika skor justru turun.
  const nextNums = criticFrameNumbers(candidate.scene.durationInFrames);
  const rawAfter = await input.renderFrames(docWithSingleScene(input.project, candidate.scene), nextNums, CRITIC_FRAME_WIDTH, signal);
  const framesAfter = rawAfter.map(toBase64);
  const reEval = await evaluateScene(
    provider,
    { scene: candidate.scene, theme, framesPngBase64: framesAfter, mode: input.quality, model: input.model, fps: input.project.settings.fps },
    signal,
  );
  totalUsage = addUsage(totalUsage, reEval.usage);
  const scoreAfter = reEval.avgScore;

  if (scoreAfter < scoreBefore) {
    return {
      sceneId: originalScene.id,
      scene: originalScene,
      scoreBefore,
      scoreAfter,
      patched: false,
      reverted: true,
      issues: initial.output.issues,
      opsApplied: [],
      usage: totalUsage,
    };
  }

  return {
    sceneId: originalScene.id,
    scene: candidate.scene,
    scoreBefore,
    scoreAfter,
    patched: true,
    reverted: false,
    issues: reEval.output.issues,
    opsApplied: candidate.ops,
    usage: totalUsage,
  };
}

/**
 * Stage 3b — CRITIC (docs/10 §10):
 * - `off`: tidak memanggil model (0 panggilan)
 * - `fast`: hanya adegan pembuka (1 adegan)
 * - `full`: semua adegan target (dan membatalkan patch yang menurunkan skor)
 */
export async function runCritic(
  provider: LLMProvider,
  input: RunCriticInput,
  callbacks: { signal?: AbortSignal | undefined; onSceneDone?: ((result: CriticSceneResult, index: number, total: number) => void) | undefined } = {},
): Promise<RunCriticResult> {
  let doc: ProjectDocumentData = structuredClone(input.project);
  let usage: Usage = { input: 0, output: 0 };
  if (input.criticMode === 'off' || doc.scenes.length === 0) {
    return { project: doc, results: [], usage };
  }
  if (provider.capabilities?.vision === false) {
    return { project: doc, results: [], usage, skippedReason: 'ai.degradation.vision' };
  }

  const allIds = input.sceneIds ? input.sceneIds.filter((id) => doc.scenes.some((s) => s.id === id)) : doc.scenes.map((s) => s.id);
  const targets = input.criticMode === 'fast' ? allIds.slice(0, 1) : allIds;
  const results: CriticSceneResult[] = [];

  for (const [index, sceneId] of targets.entries()) {
    callbacks.signal?.throwIfAborted();
    const res = await runCriticOnScene(
      provider,
      {
        project: doc,
        sceneId,
        theme: input.theme,
        renderFrames: input.renderFrames,
        quality: input.quality,
        criticMode: input.criticMode,
        model: input.model,
        validation: input.validation,
      },
      callbacks.signal,
    );
    usage = addUsage(usage, res.usage);
    if (res.patched) {
      doc = { ...doc, scenes: doc.scenes.map((s) => (s.id === res.sceneId ? res.scene : s)) };
    }
    results.push(res);
    callbacks.onSceneDone?.(res, index, targets.length);
  }

  return { project: doc, results, usage };
}
