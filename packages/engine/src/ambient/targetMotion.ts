import type { AmbientPresetData, SceneElementData } from '@gerak/scene-spec';
import type { ElementVisualState } from '../animate/state';
import { noise1D, hash01 } from '../time/noise';

/** Preset ambient yang menggerakkan ELEMEN (bukan lapisan latar). */
export const ELEMENT_AMBIENT = ['sway', 'bob', 'breathe', 'light-flicker'] as const;
export type ElementAmbient = (typeof ELEMENT_AMBIENT)[number];
export const isElementAmbient = (p: AmbientPresetData['preset']): p is ElementAmbient => (ELEMENT_AMBIENT as readonly string[]).includes(p);

/** Tanpa `target`, sway/bob/breathe berlaku untuk elemen dekoratif ini (bukan teks, grafik, rute, wajah, dll.). */
export const DECOR_TYPES: ReadonlySet<SceneElementData['type']> = new Set(['illustration', 'shape', 'icon', 'svg', 'image', 'lottie', 'character']);

/** Preset yang berlaku pada `el`: yang menunjuknya, atau yang tanpa target bila `el` dekoratif. */
export function presetsForElement(el: Pick<SceneElementData, 'id' | 'type'>, all: readonly AmbientPresetData[]): AmbientPresetData[] {
  return all.filter((p) => {
    if (!isElementAmbient(p.preset)) return false;
    if (p.target !== undefined) return p.target === el.id;
    return p.preset !== 'light-flicker' && DECOR_TYPES.has(el.type); // flicker tanpa target = overlay adegan
  });
}

export interface AmbientDelta {
  /** Pergeseran vertikal (unit kanvas). */
  dy: number;
  /** Tambahan rotasi (derajat). */
  rotation: number;
  /** Pengali skala. */
  scale: number;
  /** Pengali opasitas. */
  opacity: number;
}

const TAU = Math.PI * 2;
export const IDENTITY_DELTA: AmbientDelta = { dy: 0, rotation: 0, scale: 1, opacity: 1 };
/** Laju maksimum kelip cahaya (Hz): di bawah batas 3 Hz WCAG 2.3.1. */
export const FLICKER_HZ = 2.5;

/**
 * Gerak ambient satu elemen pada waktu `t` (detik sejak awal adegan; kontinu, tidak mengikuti `from`), skala oleh
 * `intensity` 0..1. Fungsi murni dari (preset, t, intensity, seed).
 *   sway          : rotasi ±4° (follow-through: harmonik kedua tertinggal), 0,35 Hz
 *   bob           : naik-turun ±10 unit + rotasi ±1,5°, 0,45 Hz
 *   breathe       : skala 1 ± 2%, 0,3 Hz
 *   light-flicker : opasitas 1 − 0,4·noise (lentera, api, lilin)
 */
export function ambientDelta(preset: ElementAmbient, t: number, intensity: number, seed: number): AmbientDelta {
  const i = Math.min(1, Math.max(0, intensity));
  const ph = hash01(seed, 0xa1);
  switch (preset) {
    case 'sway': {
      const phi = TAU * (0.35 * t + ph);
      return { ...IDENTITY_DELTA, rotation: (i * 4 * (Math.sin(phi) + 0.22 * Math.sin(2 * phi - 0.8))) / 1.22 };
    }
    case 'bob': {
      const phi = TAU * (0.45 * t + ph);
      return { ...IDENTITY_DELTA, dy: i * 10 * Math.sin(phi), rotation: i * 1.5 * Math.sin(phi + 0.6) };
    }
    case 'breathe':
      return { ...IDENTITY_DELTA, scale: 1 + i * 0.02 * Math.sin(TAU * (0.3 * t + ph)) };
    case 'light-flicker': {
      const n = (noise1D(seed, t * FLICKER_HZ) + 1) / 2;
      return { ...IDENTITY_DELTA, opacity: 1 - i * 0.4 * n };
    }
  }
}

/** Menerapkan semua preset yang berlaku ke keadaan elemen (dipanggil di akhir `elementState`). */
export function applyAmbient(s: ElementVisualState, presets: readonly AmbientPresetData[], t: number, seed: number): void {
  for (const p of presets) {
    if (!isElementAmbient(p.preset)) continue;
    const d = ambientDelta(p.preset, t, p.intensity, seed);
    s.y += d.dy;
    s.rotation += d.rotation;
    s.scale *= d.scale;
    s.opacity *= d.opacity;
  }
}
