export type Direction = 'left' | 'right' | 'up' | 'down';

/** Keadaan visual satu elemen pada satu frame. Semua properti sudah final (dasar + animasi). */
export interface ElementVisualState {
  /** false bila di luar jendela waktu elemen (belum mulai, sudah selesai, atau keluar tuntas). */
  visible: boolean;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  /** Putaran sumbu Y dalam derajat (preset flip). */
  rotateY: number;
  opacity: number;
  /** Blur dalam unit kanvas (0 = tajam). */
  blur: number;
  width: number | undefined;
  height: number | undefined;
  /** 0..1 untuk efek garis tergambar (draw-on); undefined = tidak dianimasikan. */
  drawProgress: number | undefined;
  clip: { kind: 'wipe' | 'mask'; direction: Direction; progress: number } | undefined;
  textReveal: { mode: 'chars' | 'words' | 'cascade'; progress: number } | undefined;
  highlight: { kind: 'sweep' | 'underline'; progress: number } | undefined;
  /** Kekuatan efek glitch 0..1 (renderer menerapkan pergeseran warna/jitter). */
  glitch: number;
  /**
   * Pola garis berjalan (preset dash-travel), dalam satuan pathLength=1: panjang garis, celah, dan offset.
   * Renderer menerapkannya pada stroke; undefined = garis utuh.
   */
  dashTravel: { dash: number; gap: number; offset: number } | undefined;
  /** Kemajuan penghitung angka 0..1 (preset count-up). */
  countUp: number | undefined;
  /** Nilai dari keyframe `color`/`fill`/`value` (mis. warna teks, tinggi chart). */
  color: string | undefined;
  fill: string | undefined;
  value: number | undefined;
  /** Kemajuan mentah (sebelum easing) animasi masuk/keluar, 0..1; untuk debug dan renderer. */
  enterProgress: number;
  exitProgress: number;
}

export const DIRECTION_VECTOR: Record<Direction, readonly [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
