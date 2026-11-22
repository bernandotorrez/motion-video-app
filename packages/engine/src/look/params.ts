import type { LookOverrideData } from '@gerak/scene-spec';

/** Kualitas look pada preview (docs/10 §6): `light` mematikan bloom, chromatic, dan blur DoF; `off` mematikan semuanya. */
export type LookQuality = 'full' | 'light' | 'off';

/** Look efektif setelah digabung dan diberi intensitas; setiap efek yang ada = menyala. */
export interface ResolvedLook {
  grain?: { amount: number; size: number; animated: boolean };
  texture?: { kind: 'paper' | 'parchment' | 'canvas' | 'concrete'; opacity: number };
  vignette?: { strength: number; softness: number; color: string };
  colorGrade?: { lut?: string; lift: readonly [number, number, number]; gamma: readonly [number, number, number]; gain: readonly [number, number, number]; saturation: number };
  bloom?: { threshold: number; intensity: number };
  lightLeak?: { position: readonly [number, number]; color: string; intensity: number };
  dustScratches?: { density: number };
  chromatic?: { amount: number };
  depthOfField?: boolean;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
const triple = (v: readonly number[] | undefined, fallback: number): readonly [number, number, number] => [v?.[0] ?? fallback, v?.[1] ?? fallback, v?.[2] ?? fallback];

/**
 * Menggabungkan look bawaan tema dengan penimpaan adegan (efek per efek: adegan menang), lalu menerapkan
 * `intensity` global 0..1 (pengguna "mengubah intensitasnya") dan `quality`. Murni.
 *
 * Intensitas menskalakan kekuatan tiap efek (grain, tekstur, vignette, bloom, kebocoran cahaya, debu, chromatic,
 * dan jarak grading dari netral). `colorGrade` tanpa pengaturan = netral; tekstur dengan `kind: 'none'` = mati.
 */
export function resolveLook(themeLook: LookOverrideData | undefined, sceneLook: LookOverrideData | undefined, intensity = 1, quality: LookQuality = 'full'): ResolvedLook {
  if (quality === 'off') return {};
  const k = clamp01(intensity);
  const m: LookOverrideData = { ...themeLook, ...sceneLook };
  const out: ResolvedLook = {};

  if (m.grain) out.grain = { amount: clamp01(m.grain.amount) * k, size: Math.min(10, Math.max(0.1, m.grain.size)), animated: m.grain.animated };
  if (m.texture && m.texture.kind !== 'none') out.texture = { kind: m.texture.kind, opacity: clamp01(m.texture.opacity) * k };
  if (m.vignette) out.vignette = { strength: clamp01(m.vignette.strength) * k, softness: clamp01(m.vignette.softness), color: m.vignette.color ?? '#000000' };
  if (m.colorGrade) {
    const g = m.colorGrade;
    // Menuju netral saat intensitas turun: lift 0, gamma 1, gain 1, saturasi 1.
    const mix = (v: number, neutral: number) => neutral + (v - neutral) * k;
    out.colorGrade = {
      ...(g.lut ? { lut: g.lut } : {}),
      lift: triple(g.lift, 0).map((v) => mix(v, 0)) as unknown as [number, number, number],
      gamma: triple(g.gamma, 1).map((v) => mix(Math.max(0.1, v), 1)) as unknown as [number, number, number],
      gain: triple(g.gain, 1).map((v) => mix(v, 1)) as unknown as [number, number, number],
      saturation: mix(g.saturation ?? 1, 1),
    };
  }
  if (m.lightLeak) out.lightLeak = { position: [m.lightLeak.position[0], m.lightLeak.position[1]], color: m.lightLeak.color, intensity: clamp01(m.lightLeak.intensity) * k };
  if (m.dustScratches) out.dustScratches = { density: clamp01(m.dustScratches.density) * k };
  if (quality === 'full') {
    if (m.bloom) out.bloom = { threshold: clamp01(m.bloom.threshold), intensity: Math.min(3, Math.max(0, m.bloom.intensity)) * k };
    if (m.chromatic) out.chromatic = { amount: clamp01(m.chromatic.amount) * k };
    if (m.depthOfField) out.depthOfField = true;
  }
  return out;
}

/** Adakah efek yang menggambar sesuatu (setelah intensitas)? */
export function hasLook(look: ResolvedLook): boolean {
  return Object.values(look).some((v) => v !== undefined);
}
