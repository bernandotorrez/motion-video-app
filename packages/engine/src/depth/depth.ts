import type { CameraState } from '../scene/camera';

/** docs/03: `depth` default 0.3. 0 = paling dekat kamera, 1 = horizon. */
export const DEFAULT_DEPTH = 0.3;

const clamp01 = (n: number): number => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

/**
 * Parallax (docs/10 §3): kamera menggeser/memperbesar layer sebesar `(1 − depth)` dari gerak penuh. Depth 0 (depan)
 * mengikuti kamera sepenuhnya; depth 1 (horizon) diam. Zoom dan rotasi diskalakan dengan faktor yang sama, jadi
 * push-in membuat layer dekat membesar jauh lebih cepat daripada langit.
 */
export function layerCamera(camera: CameraState, depth: number): CameraState {
  const k = 1 - clamp01(depth);
  return { x: camera.x * k, y: camera.y * k, zoom: 1 + (camera.zoom - 1) * k, rotation: camera.rotation * k };
}

export interface AtmosphereLike {
  color: string;
  strength: number;
  fog?: boolean | undefined;
}

/** Ambang depth mulai berkabut: 0,5 (docs/10 §3); `fog: true` menurunkannya ke 0,3 (kabut lebih tebal dan lebih dekat). */
export function fogThreshold(atmosphere: AtmosphereLike): number {
  return atmosphere.fog ? 0.3 : 0.5;
}

/**
 * Porsi warna kabut yang dicampur ke layer (0..1): `depth × strength` bila depth melewati ambang, selain itu 0.
 * Naik menurut depth, jadi layer terjauh paling pudar.
 */
export function fogAmount(depth: number, atmosphere: AtmosphereLike | undefined): number {
  if (!atmosphere) return 0;
  const d = clamp01(depth);
  if (d <= fogThreshold(atmosphere)) return 0;
  return clamp01(d * clamp01(atmosphere.strength));
}

/** Kuantisasi 1/50: jumlah filter SVG tetap kecil dan hasilnya stabil antar frame. */
export const FOG_STEPS = 50;
export const fogStep = (amount: number): number => Math.round(clamp01(amount) * FOG_STEPS);
export const fogFilterId = (sceneId: string, step: number): string => `gk-fog-${sceneId}-${step}`;

export interface DepthOfFieldLike {
  focusDepth: number;
  strength: number;
}

/** Jarak depth dari bidang fokus × kekuatan (0..1). Dipakai sebagai penanda `data-gk-dof` untuk pass look (T-146). */
export function dofDistance(depth: number, dof: DepthOfFieldLike | undefined): number {
  if (!dof) return 0;
  return clamp01(Math.abs(clamp01(depth) - clamp01(dof.focusDepth)) * clamp01(dof.strength));
}

/** Radius blur CSS (unit kanvas) untuk jarak DoF 0..1; maksimum 6 unit supaya "sedikit blur" tetap terbaca. */
export const DOF_MAX_BLUR_UNITS = 6;
export const dofBlurUnits = (distance: number): number => clamp01(distance) * DOF_MAX_BLUR_UNITS;
