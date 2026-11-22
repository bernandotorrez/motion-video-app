import type { ProjectDocumentData } from '@gerak/scene-spec';
import type { RenderPreset } from './renderPlan';

/** Pengaturan sub-frame default untuk ekspor kualitas tinggi (docs/02 ADR-007, docs/10 §8). */
export const DEFAULT_MOTION_BLUR = { samples: 4 as const, shutter: 0.5 };

export interface MotionBlurConfig {
  samples: 1 | 4 | 8;
  shutter: number;
}

export interface SceneBounds {
  start: number;
  end: number;
  motionBlur: NonNullable<ProjectDocumentData['scenes'][number]['look']>['motionBlur'];
}

export interface MotionBlurTimeline {
  total: number;
  scenes: SceneBounds[];
}

export function buildMotionBlurTimeline(doc: Pick<ProjectDocumentData, 'scenes'>): MotionBlurTimeline {
  const scenes: SceneBounds[] = [];
  let at = 0;
  for (const scene of doc.scenes) {
    const start = at;
    at += scene.durationInFrames;
    scenes.push({ start, end: at, motionBlur: scene.look?.motionBlur });
  }
  return { total: at, scenes };
}

function sceneAt(timeline: MotionBlurTimeline, frame: number): SceneBounds | undefined {
  if (timeline.scenes.length === 0 || timeline.total <= 0) return undefined;
  const f = Math.min(timeline.total - 1, Math.max(0, Math.floor(frame)));
  let lo = 0;
  let hi = timeline.scenes.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (timeline.scenes[mid]!.start <= f) lo = mid;
    else hi = mid - 1;
  }
  return timeline.scenes[lo];
}

/**
 * Konfigurasi motion blur efektif untuk frame ini.
 * Hanya aktif pada ekspor kualitas tinggi (`preset === 'high'`); `draft`/`standard` selalu 1 sampel.
 */
export function motionBlurForFrame(
  doc: Pick<ProjectDocumentData, 'scenes'>,
  frame: number,
  preset: RenderPreset,
  timeline = buildMotionBlurTimeline(doc),
): MotionBlurConfig {
  if (preset !== 'high') return { samples: 1, shutter: 0 };
  const active = sceneAt(timeline, frame);
  const spec = active?.motionBlur;
  const samples = spec?.samples ?? DEFAULT_MOTION_BLUR.samples;
  const shutter = spec?.shutter ?? DEFAULT_MOTION_BLUR.shutter;
  if (samples === 1 || shutter <= 0) return { samples: 1, shutter: 0 };
  return { samples, shutter };
}

/**
 * Daftar nomor frame (pecahan) untuk sub-frame sampling pada `frame`, terpusat di sekitar `frame` selebar `shutter`
 * dan dijepit ke batas adegan aktif agar potongan adegan (`cut`) tidak bocor ke frame sebelahnya.
 */
export function subFrameSamples(
  doc: Pick<ProjectDocumentData, 'scenes'>,
  frame: number,
  preset: RenderPreset,
  timeline = buildMotionBlurTimeline(doc),
): number[] {
  const cfg = motionBlurForFrame(doc, frame, preset, timeline);
  if (cfg.samples === 1 || timeline.total <= 0) return [frame];
  const active = sceneAt(timeline, frame);
  if (!active) return [frame];
  const minF = Math.max(0, active.start);
  const maxF = Math.max(minF, Math.min(timeline.total - 1, active.end - 1e-4));
  const clamp = (v: number) => Math.min(maxF, Math.max(minF, v));
  return Array.from({ length: cfg.samples }, (_, i) => clamp(frame + ((i + 0.5) / cfg.samples - 0.5) * cfg.shutter));
}

/**
 * Merata-ratakan N bitmap BGRA mentah dengan panjang identik (satu byte per kanal, dibulatkan ke bilangan bulat terdekat).
 * Piksel diam menghasilkan nilai persis sama (`N * v / N === v`), sedangkan piksel bergerak terbaur sepanjang vektor gerak.
 */
export function averageBgraBuffers(buffers: readonly Buffer[]): Buffer {
  if (buffers.length === 0) throw new RangeError('Minimal satu bitmap dibutuhkan');
  if (buffers.length === 1) return buffers[0]!;
  const count = buffers.length;
  const len = buffers[0]!.length;
  for (let k = 1; k < count; k += 1) {
    if (buffers[k]!.length !== len) throw new RangeError('Ukuran bitmap sub-frame tidak seragam');
  }
  const out = Buffer.allocUnsafe(len);
  const half = count >> 1;
  for (let i = 0; i < len; i += 1) {
    let sum = half;
    for (let k = 0; k < count; k += 1) sum += buffers[k]![i]!;
    out[i] = (sum / count) | 0;
  }
  return out;
}
