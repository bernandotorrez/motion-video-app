import type { MotionStyleData } from '@gerak/scene-spec';
import { DEFAULT_VIBE, type VibeValues } from './presets';

export interface MappedMotionStyle {
  vibe: VibeValues;
  /** Skala durasi masuk (Tempo 0 -> 1.4x lambat, Tempo 50 -> 1.0x, Tempo 100 -> 0.6x cepat). */
  enterDurationScale: number;
  /** Skala durasi keluar sebanding dengan Tempo. */
  exitDurationScale: number;
  /** Skala jeda stagger grup. */
  staggerScale: number;
  /** Pengali amplitudo penekanan & ambient (energy). */
  energyScale: number;
  /** Pengali gerak kamera (0..1.8). */
  cameraScale: number;
  /** Pengali jumlah partikel / ornamen (0.3..1.7). */
  densityScale: number;
  /** Pengali grain/tekstur (0 = mati sepenuhnya). */
  grainFactor: number;
  /** Bias lengkung suasana hangat/cerah vs tegas (0..1). */
  moodFactor: number;
}

const clamp100 = (n: number): number => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 50));

/**
 * Mengubah 6 nilai slider "Gaya Gerak" (0..100) menjadi parameter engine deterministik (T-161).
 */
export function vibeToMotionStyle(vibe: VibeValues = DEFAULT_VIBE): MappedMotionStyle {
  const energy = clamp100(vibe.energy);
  const mood = clamp100(vibe.mood);
  const tempo = clamp100(vibe.tempo);
  const camera = clamp100(vibe.camera);
  const density = clamp100(vibe.density);
  const texture = clamp100(vibe.texture);

  const enterDurationScale = Number((1.4 - (tempo / 100) * 0.8).toFixed(4));
  const exitDurationScale = Number((1.3 - (tempo / 100) * 0.6).toFixed(4));
  const staggerScale = enterDurationScale;
  const energyScale = Number((0.45 + (energy / 100) * 1.15).toFixed(4));
  const cameraScale = Number(((camera / 100) * 1.8).toFixed(4));
  const densityScale = Number((0.3 + (density / 100) * 1.4).toFixed(4));
  const grainFactor = texture <= 0 ? 0 : Number((texture / 50).toFixed(4));
  const moodFactor = Number((mood / 100).toFixed(4));

  return {
    vibe: { energy, mood, tempo, camera, density, texture },
    enterDurationScale,
    exitDurationScale,
    staggerScale,
    energyScale,
    cameraScale,
    densityScale,
    grainFactor,
    moodFactor,
  };
}

/** Menggabungkan tingkat `MotionStyle` proyek → adegan → elemen (level paling spesifik menimpa). */
export function mergeMotionStyles(
  projectStyle?: MotionStyleData | undefined,
  sceneStyle?: MotionStyleData | undefined,
  elementStyle?: MotionStyleData | undefined,
): MotionStyleData | undefined {
  const layers = [projectStyle, sceneStyle, elementStyle].filter((x): x is MotionStyleData => x !== undefined);
  if (layers.length === 0) return undefined;
  const last = layers[layers.length - 1]!;
  return {
    vibe: { ...last.vibe },
    ...(last.presetId ? { presetId: last.presetId } : {}),
    ...(last.beatSync ? { beatSync: { ...last.beatSync } } : {}),
  };
}

/** Menghasilkan parameter efektif dari proyek + adegan + elemen sekaligus. */
export function resolveEffectiveMotionStyle(
  projectStyle?: MotionStyleData | undefined,
  sceneStyle?: MotionStyleData | undefined,
  elementStyle?: MotionStyleData | undefined,
): MappedMotionStyle | undefined {
  const merged = mergeMotionStyles(projectStyle, sceneStyle, elementStyle);
  return merged ? vibeToMotionStyle(merged.vibe) : undefined;
}
