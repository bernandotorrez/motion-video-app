import { z } from 'zod';
import { ASPECTS } from '@gerak/scene-spec';
import { RENDER_PRESETS } from './settings';

export const EXPORT_FORMATS = ['mp4', 'webm', 'gif', 'png-sequence'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** Memulai ekspor video (MP4/WebM/GIF/PNG sequence) termasuk multi-rasio & GPU opsional (T-165, T-094, T-095). */
export const RenderRequest = z.strictObject({
  projectId: z.string().min(1),
  preset: z.enum(RENDER_PRESETS).optional(),
  format: z.enum(EXPORT_FORMATS).optional(),
  aspect: z.enum(ASPECTS).optional(),
  aspects: z.array(z.enum(ASPECTS)).min(1).max(4).optional(),
  hardwareAccel: z.boolean().optional(),
  /** Lokasi simpan dari `render:pickOutput` (token, bukan path: renderer tak pernah menentukan path tulis sendiri). Kosong → folder `renders/` proyek. */
  outputToken: z.string().min(1).max(64).optional(),
  /** Lanjutkan ekspor sebelumnya (potongan yang selesai dilewati) bila dokumen dan preset masih sama. */
  resume: z.boolean().optional(),
  /** Ekspor tanpa elemen code (pengguna Gratis memilih ini saat diminta Pro). */
  stripCode: z.boolean().optional(),
});

export const ExportCaptionsRequest = z.strictObject({
  projectId: z.string().min(1),
  format: z.enum(['srt', 'vtt']),
});

export const ExportCaptionsResult = z.strictObject({
  path: z.string(),
  content: z.string(),
  count: z.number().int().min(0),
});

/** Perkiraan ukuran/waktu ekspor + sisa ekspor yang bisa dilanjutkan (docs/06 §4.6). Semua angka perkiraan. */
export const RenderEstimateRequest = z.strictObject({ projectId: z.string().min(1), preset: z.enum(RENDER_PRESETS).optional() });
export const RenderEstimate = z.strictObject({
  preset: z.enum(RENDER_PRESETS),
  width: z.number().int(),
  height: z.number().int(),
  fps: z.number(),
  frames: z.number().int().min(0),
  durationSec: z.number().min(0),
  approxMB: z.number().min(0),
  approxSeconds: z.number().min(0),
  /** Ada ekspor yang terhenti dan bisa dilanjutkan untuk preset ini. */
  resumable: z.strictObject({ chunksDone: z.number().int(), chunksTotal: z.number().int() }).optional(),
});
export type RenderEstimateData = z.infer<typeof RenderEstimate>;

/** Dialog simpan bawaan OS; mengembalikan token lokasi (dan nama berkas untuk ditampilkan), atau kosong bila dibatalkan. */
export const RenderPickOutputRequest = z.strictObject({ projectId: z.string().min(1), preset: z.enum(RENDER_PRESETS).optional() });
export const RenderPickOutputResult = z.strictObject({ token: z.string(), fileName: z.string(), folder: z.string() }).nullable();

/** Membuka/menampilkan hasil ekspor. Hanya berkas yang dihasilkan aplikasi ini pada sesi ini (daftar di main) yang diterima. */
export const RenderFileRequest = z.strictObject({ path: z.string().min(1).max(1000), action: z.enum(['open', 'reveal']) });

/** Payload `job:delta` (kind `render`): kemajuan terperinci selain persentase di `job:progress`. */
export const RenderProgressDelta = z.strictObject({
  framesDone: z.number().int().min(0),
  framesTotal: z.number().int().min(0),
  chunksDone: z.number().int().min(0),
  chunksTotal: z.number().int().min(0),
  /** Perkiraan sisa detik; kosong sebelum ada cukup data. */
  etaSeconds: z.number().int().min(0).optional(),
});

/** Payload `job:done` untuk `render:start`. `path` = berkas MP4 di folder `renders/` proyek. */
export const RenderResult = z.strictObject({
  kind: z.literal('render'),
  path: z.string(),
  frames: z.number().int().min(1),
  elapsedMs: z.number().min(0),
  /** Potongan yang dilewati karena sudah selesai pada ekspor sebelumnya. */
  resumed: z.number().int().min(0),
});
export type RenderResultData = z.infer<typeof RenderResult>;
