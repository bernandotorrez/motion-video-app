import type { ProjectDocumentData } from '@gerak/scene-spec';

export type RenderPreset = 'draft' | 'standard' | 'high';

export interface PresetSettings {
  /** Skala terhadap ukuran proyek (draft lebih kecil dan cepat). */
  scale: number;
  crf: number;
  x264Preset: 'veryfast' | 'medium' | 'slow';
}

/** Preset ekspor (docs/06 §4.6). Standar = ukuran proyek, CRF 18, `medium` (docs/02 §7.2). */
export const PRESETS: Record<RenderPreset, PresetSettings> = {
  draft: { scale: 2 / 3, crf: 28, x264Preset: 'veryfast' },
  standard: { scale: 1, crf: 18, x264Preset: 'medium' },
  high: { scale: 1, crf: 14, x264Preset: 'slow' },
};

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** Ukuran keluaran: skala preset, selalu genap (yuv420p tidak menerima sisi ganjil). */
export function outputSize(settings: Pick<ProjectDocumentData['settings'], 'width' | 'height'>, preset: RenderPreset): { width: number; height: number } {
  const s = PRESETS[preset].scale;
  return { width: even(settings.width * s), height: even(settings.height * s) };
}

export interface Chunk {
  index: number;
  /** Frame global awal (inklusif) dan akhir (eksklusif). */
  start: number;
  end: number;
}

/** Membagi `total` frame menjadi potongan berurutan @ `chunkFrames` (yang terakhir boleh lebih pendek). */
export function planChunks(total: number, chunkFrames: number): Chunk[] {
  if (!Number.isInteger(total) || total <= 0) return [];
  const size = Math.max(1, Math.floor(chunkFrames));
  const out: Chunk[] = [];
  for (let start = 0, index = 0; start < total; start += size, index += 1) out.push({ index, start, end: Math.min(total, start + size) });
  return out;
}

/** ± 5 detik per potongan: cukup besar agar keyframe/overhead ffmpeg kecil, cukup kecil agar batal/lanjut murah. */
export const chunkFramesFor = (fps: number): number => Math.max(1, Math.round(fps * 5));

/** Perkiraan sisa waktu (detik) dari laju rata-rata; `undefined` sebelum ada cukup data. */
export function etaSeconds(done: number, total: number, elapsedMs: number): number | undefined {
  if (done <= 0 || elapsedMs < 1000 || done >= total) return done >= total ? 0 : undefined;
  return Math.round(((total - done) * elapsedMs) / done / 1000);
}

export interface RenderEstimate {
  width: number;
  height: number;
  fps: number;
  frames: number;
  durationSec: number;
  approxMB: number;
  approxSeconds: number;
}

/** Bit per piksel per frame hasil x264 untuk konten vektor datar (kasar; selalu ditampilkan sebagai "perkiraan"). */
const BITS_PER_PIXEL: Record<RenderPreset, number> = { draft: 0.04, standard: 0.08, high: 0.14 };
/** Laju render per pekerja pada 1080p (±11 fps terukur di mesin pengembangan: 4 pekerja ≈ 44 fps). */
const FPS_PER_WORKER_1080P = 11;

/** Perkiraan ukuran berkas dan lama ekspor untuk ringkasan di dialog (docs/06 §4.6). */
export function estimateRender(
  doc: { settings: { width: number; height: number; fps: number }; scenes: readonly { durationInFrames: number }[] },
  preset: RenderPreset,
  workers: number,
): RenderEstimate {
  const { width, height } = outputSize(doc.settings, preset);
  const fps = doc.settings.fps;
  const frames = doc.scenes.reduce((n, s) => n + s.durationInFrames, 0);
  const approxMB = (frames * width * height * BITS_PER_PIXEL[preset]) / 8 / 1_000_000;
  const rate = Math.max(1, workers) * FPS_PER_WORKER_1080P * ((1920 * 1080) / (width * height));
  return { width, height, fps, frames, durationSec: frames / fps, approxMB: Math.round(approxMB * 10) / 10, approxSeconds: Math.ceil(frames / rate) };
}
