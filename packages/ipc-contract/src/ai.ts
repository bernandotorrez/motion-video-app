import { z } from 'zod';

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
