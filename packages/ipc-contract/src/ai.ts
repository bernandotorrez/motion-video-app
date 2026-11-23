import { z } from 'zod';
import { Scene } from '@gerak/scene-spec';

export const QUALITY_MODES = ['economy', 'balanced', 'max'] as const;
export const CRITIC_MODES = ['off', 'fast', 'full'] as const;

/** Estimasi biaya sebelum generate. Hanya panjang brief yang penting, tetapi teksnya dikirim agar hitungan tetap di main. */
export const EstimateCostInput = z.strictObject({
  brief: z.string().max(20_000),
  durationSec: z.number().min(1).max(3600).optional(),
  sceneCount: z.number().int().min(1).max(40).optional(),
  quality: z.enum(QUALITY_MODES).default('balanced'),
  skipStoryboard: z.boolean().optional(),
  criticMode: z.enum(CRITIC_MODES).optional(),
});

const Range = z.strictObject({ low: z.number(), expected: z.number(), high: z.number() });

const StageEstimate = z.strictObject({
  stage: z.enum(['plan', 'scenes', 'critic']),
  model: z.string(),
  calls: z.number().int(),
  tokens: z.strictObject({ input: z.number(), output: z.number(), cacheRead: z.number(), cacheWrite: z.number() }),
  usd: z.number().optional(),
});

export const CostEstimateData = z.strictObject({
  approximate: z.literal(true),
  priceUpdated: z.string(),
  sceneCount: z.number().int(),
  stages: z.array(StageEstimate),
  tokens: z.strictObject({ input: z.number(), output: z.number(), cached: z.number() }),
  /** Kosong bila model aktif tidak punya harga (profil kustom tanpa isian harga): UI menampilkan "harga belum diketahui". */
  usd: Range.optional(),
  idr: Range.optional(),
  seconds: z.strictObject({ low: z.number(), high: z.number() }),
});
export type CostEstimateDataType = z.infer<typeof CostEstimateData>;

/** Brief → storyboard (PLAN), atau naskah sendiri → storyboard (SEGMENT) bila `script` diisi. */
export const PlanRequest = z.strictObject({
  projectId: z.string().min(1),
  /** Brief bebas. Kosong → memakai `meta.brief` proyek. Diabaikan bila `script` diisi. */
  brief: z.string().max(20_000).optional(),
  /** Naskah pengguna: dipecah menjadi adegan TANPA mengubah narasinya. */
  script: z.string().min(1).max(60_000).optional(),
  durationSec: z.number().min(5).max(600),
  audience: z.string().max(200).optional(),
  language: z.string().min(2).max(10).optional(),
  quality: z.enum(QUALITY_MODES).default('balanced'),
  /** Proyek yang sudah punya adegan baru boleh direncanakan ulang bila ini `true` (adegan lama dibuang). */
  replace: z.boolean().default(false),
});

/** Storyboard → adegan animasi. Tanpa `storyboardIds` = semua adegan storyboard. */
export const GenerateScenesRequest = z.strictObject({
  projectId: z.string().min(1),
  storyboardIds: z.array(z.string().min(1)).min(1).max(200).optional(),
  quality: z.enum(QUALITY_MODES).default('balanced'),
  criticMode: z.enum(CRITIC_MODES).optional(),
});

export const JobStarted = z.strictObject({ jobId: z.string() });

/** Payload `job:delta` dari pipeline AI (`kind` membedakan bentuknya). */
export const PlanSceneDelta = z.strictObject({ index: z.number().int().min(0), title: z.string() });
export const SceneResultDelta = z.strictObject({
  index: z.number().int().min(0),
  storyboardId: z.string(),
  status: z.enum(['ready', 'error', 'cancelled']),
  repairRounds: z.number().int().min(0),
  sceneId: z.string().optional(),
  fixes: z.number().int().min(0),
  /** Hasil Stage ILLUSTRATE untuk permintaan gambar di adegan ini (kosong = tak ada permintaan). */
  illustrations: z.strictObject({ drawn: z.number().int(), cached: z.number().int(), fallbacks: z.number().int(), failures: z.number().int() }).optional(),
});

/** Menulis ulang SATU adegan storyboard (adegan lain tidak disentuh). */
export const RegenerateSceneRequest = z.strictObject({
  projectId: z.string().min(1),
  storyboardId: z.string().min(1),
  /** Arahan singkat untuk adegan ini (mis. "lebih santai"). */
  instruction: z.string().trim().max(300).optional(),
  quality: z.enum(QUALITY_MODES).default('balanced'),
});

/** Edit lewat chat (Stage EDIT): satu permintaan pengguna → balasan + patch yang SUDAH tervalidasi. Renderer yang menerapkannya (satu langkah undo). */
export const ChatEditRequest = z.strictObject({
  projectId: z.string().min(1),
  message: z.string().trim().min(1).max(2000),
  /** Konteks terfokus: adegan yang sedang dilihat dan elemen terpilih. */
  focus: z.strictObject({ sceneId: z.string().min(1).optional(), elementId: z.string().min(1).optional() }).optional(),
  /** Riwayat chat sebelumnya (maks. 10 terakhir dipakai). */
  history: z.array(z.strictObject({ role: z.enum(['user', 'assistant']), text: z.string().max(2000) })).max(40).default([]),
  /** Bahasa UI untuk balasan, mis. `id`. */
  uiLanguage: z.string().min(2).max(10).default('id'),
  quality: z.enum(QUALITY_MODES).default('balanced'),
});

/** Operasi RFC 6902 berbasis ID yang sudah terbukti valid terhadap dokumen saat permintaan dibuat. */
export const ChatPatchOp = z.union([
  z.strictObject({ op: z.enum(['add', 'replace', 'test']), path: z.string(), value: z.unknown() }),
  z.strictObject({ op: z.literal('remove'), path: z.string() }),
  z.strictObject({ op: z.enum(['move', 'copy']), from: z.string(), path: z.string() }),
]);

/** Payload `job:done` untuk `ai:chatEdit`. */
export const ChatEditResult = z.strictObject({
  kind: z.literal('edit'),
  reply: z.string(),
  scope: z.enum(['element', 'scene', 'project']),
  patch: z.array(ChatPatchOp),
  needsRegenerate: z.strictObject({ sceneIds: z.array(z.string()), reason: z.string() }).optional(),
  repaired: z.boolean(),
});
export type ChatEditResultData = z.infer<typeof ChatEditResult>;

/** Payload `job:delta` (kind `reply`): balasan yang tumbuh selagi mengalir (seluruh teks sampai saat ini). */
export const ChatReplyDelta = z.strictObject({ text: z.string() });

export const AIModelDescriptor = z.strictObject({
  id: z.string(),
  displayName: z.string(),
  contextTokens: z.number().int().optional(),
  maxOutputTokens: z.number().int().optional(),
  pricing: z.strictObject({ inputPerMTok: z.number(), outputPerMTok: z.number(), currency: z.literal('USD') }).optional(),
  testedCompatibility: z.enum(['good', 'fair', 'limited']).optional(),
});

export const ListModelsInput = z.strictObject({
  provider: z.enum(['anthropic', 'google', 'custom']).optional(),
  profileId: z.string().optional(),
});

export const ListModelsResult = z.strictObject({
  models: z.array(AIModelDescriptor),
  source: z.enum(['api', 'static']),
});

export const ProbeProfileInput = z.strictObject({
  profileId: z.string().min(1),
});

export const ProbeProfileResult = z.strictObject({
  capabilities: z.record(z.string(), z.unknown()),
  compatibility: z.enum(['good', 'fair', 'limited']),
  miniScenePassed: z.boolean(),
  warnings: z.array(z.string()),
  probedAt: z.string(),
});

export const TtsVoiceInfo = z.strictObject({
  id: z.string(),
  name: z.string(),
  language: z.string(),
  gender: z.enum(['male', 'female', 'neutral']).optional(),
  previewUrl: z.string().optional(),
});

export const ListVoicesInput = z.strictObject({
  provider: z.enum(['elevenlabs', 'gemini']).optional(),
  language: z.string().max(20).optional(),
});

export const ListVoicesResult = z.strictObject({
  voices: z.array(TtsVoiceInfo),
});

export const PreviewVoiceInput = z.strictObject({
  provider: z.enum(['elevenlabs', 'gemini']),
  voiceId: z.string().min(1),
  speed: z.number().min(0.7).max(1.3).default(1),
  language: z.string().max(20).default('id'),
});

export const PreviewVoiceResult = z.strictObject({
  base64Audio: z.string(),
  mime: z.enum(['audio/mpeg', 'audio/wav']),
});

export const GenerateVoiceInput = z.strictObject({
  projectId: z.string().min(1),
  storyboardIds: z.array(z.string().min(1)).optional(),
  previousNarration: z.record(z.string(), z.string()).optional(),
});

export const AudioLibraryListResult = z.strictObject({
  music: z.array(
    z.strictObject({
      id: z.string(),
      title: z.strictObject({ id: z.string(), en: z.string() }),
      mood: z.string(),
      bpm: z.number(),
      durationSec: z.number(),
      license: z.literal('CC0-1.0'),
      attribution: z.string(),
    }),
  ),
  sfx: z.array(
    z.strictObject({
      id: z.string(),
      title: z.strictObject({ id: z.string(), en: z.string() }),
      category: z.enum(['whoosh', 'pop', 'chime', 'click', 'impact', 'riser']),
      durationSec: z.number(),
      license: z.literal('CC0-1.0'),
      attribution: z.string(),
    }),
  ),
  attribution: z.string(),
});

export const PreviewBuiltinAudioInput = z.strictObject({
  kind: z.enum(['music', 'sfx']),
  id: z.string().min(1),
});

export const AttachMusicInput = z.strictObject({
  projectId: z.string().min(1),
  trackId: z.string().min(1),
  volume: z.number().min(0).max(1).default(0.25),
});

export const AddSfxInput = z.strictObject({
  projectId: z.string().min(1),
  sfxId: z.string().min(1),
  atFrame: z.number().int().min(0).max(100_000),
  volume: z.number().min(0).max(1).default(0.8),
});

export const DetectBeatsInput = z.strictObject({
  projectId: z.string().min(1),
  snapCuts: z.boolean().default(false),
});

export const PROMPT_FORMAT_PRESETS = ['none', 'myth-vs-fact', 'top-n', 'story-hook'] as const;
export type PromptFormatPresetData = (typeof PROMPT_FORMAT_PRESETS)[number];

export const ImprovePromptInput = z.strictObject({
  brief: z.string().min(1).max(4000),
  language: z.string().min(2).max(12).default('id'),
  audience: z.string().max(200).optional(),
  formatPreset: z.enum(PROMPT_FORMAT_PRESETS).default('none'),
});

export const ImprovePromptResult = z.strictObject({
  improvedBrief: z.string(),
  suggestedTitle: z.string(),
  rationales: z.array(z.string()),
});
export type ImprovePromptResultData = z.infer<typeof ImprovePromptResult>;

export const SuggestHooksInput = z.strictObject({
  narration: z.string().max(3000),
  topic: z.string().max(200),
  language: z.string().min(2).max(12).default('id'),
});

export const SuggestHooksResult = z.strictObject({
  score: z.number().int().min(0).max(100),
  feedback: z.string(),
  alternatives: z.array(z.string()),
});
export type SuggestHooksResultData = z.infer<typeof SuggestHooksResult>;

export const GenerateVariationsInput = z.strictObject({
  projectId: z.string().min(1),
  storyboardId: z.string().min(1),
});

export const SceneVariationData = z.strictObject({
  id: z.string(),
  label: z.string(),
  styleNote: z.string(),
  scene: Scene,
});

export const GenerateVariationsResult = z.strictObject({
  variations: z.array(SceneVariationData),
});
export type GenerateVariationsResultData = z.infer<typeof GenerateVariationsResult>;

export const UsageByMonthRow = z.strictObject({
  month: z.string(),
  calls: z.number().int().min(0),
  inputTokens: z.number().int().min(0),
  outputTokens: z.number().int().min(0),
  costUsd: z.number().min(0),
});

export const UsageByProjectRow = z.strictObject({
  projectId: z.string(),
  title: z.string(),
  calls: z.number().int().min(0),
  inputTokens: z.number().int().min(0),
  outputTokens: z.number().int().min(0),
  costUsd: z.number().min(0),
});

export const UsageSummaryResult = z.strictObject({
  totalUsd: z.number().min(0),
  totalInputTokens: z.number().int().min(0),
  totalOutputTokens: z.number().int().min(0),
  byMonth: z.array(UsageByMonthRow),
  byProject: z.array(UsageByProjectRow),
});
export type UsageSummaryResultData = z.infer<typeof UsageSummaryResult>;
