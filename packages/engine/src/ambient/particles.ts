import { hash01 } from '../time/noise';

export const PARTICLE_KINDS = ['confetti', 'snow', 'sparkles', 'bubbles', 'stars', 'dust', 'embers', 'ash', 'fireflies', 'petals', 'rain'] as const;
export type ParticleKind = (typeof PARTICLE_KINDS)[number];
export type ParticleShape = 'circle' | 'rect' | 'star' | 'ring' | 'petal' | 'line';

export interface Particle {
  /** Pusat partikel di dalam kotak (unit kanvas, 0..w dan 0..h; boleh sedikit di luar saat masuk/keluar). */
  x: number;
  y: number;
  size: number;
  /** Tinggi untuk bentuk `rect`/`petal`; panjang goresan untuk `line`. */
  height: number;
  rotation: number;
  opacity: number;
  colorIndex: number;
  shape: ParticleShape;
}

const TAU = Math.PI * 2;
const wrap = (v: number, max: number) => ((v % max) + max) % max;

/**
 * Keadaan partikel ke-`i` pada `frame`. Murni: hanya bergantung pada (seed, i, frame), tanpa simulasi
 * bertahap, sehingga identik di preview/render dan aman di-seek. Berkelip dengan frekuensi < 1,5 Hz
 * (jauh di bawah batas 3 Hz WCAG 2.3.1).
 */
export function particle(
  kind: ParticleKind,
  i: number,
  box: { w: number; h: number },
  frame: number,
  fps: number,
  seed: number,
  colorCount: number,
): Particle {
  const r = (k: number) => hash01(seed, i, k);
  const t = frame / fps;
  const margin = 40;
  const span = box.h + margin * 2;
  const colorIndex = Math.floor(r(20) * Math.max(1, colorCount));
  const base = { colorIndex, rotation: 0, height: 0 };

  switch (kind) {
    case 'confetti': {
      const size = 8 + r(1) * 10;
      const spin = (90 + r(3) * 270) * (r(11) < 0.5 ? -1 : 1);
      return {
        ...base, size, height: size * 0.5, shape: 'rect', opacity: 1,
        x: r(6) * box.w + Math.sin(TAU * ((0.3 + r(5) * 0.7) * t + r(8))) * (20 + r(4) * 40),
        y: wrap(r(7) * span + (80 + r(2) * 140) * t, span) - margin,
        rotation: r(9) * 360 + spin * t,
      };
    }
    case 'snow':
      return {
        ...base, size: 3 + r(1) * 6, shape: 'circle', opacity: 0.5 + r(5) * 0.5,
        x: r(6) * box.w + Math.sin(TAU * ((0.2 + r(4) * 0.4) * t + r(8))) * (15 + r(3) * 25),
        y: wrap(r(7) * span + (40 + r(2) * 80) * t, span) - margin,
      };
    case 'bubbles':
      return {
        ...base, size: 10 + r(1) * 30, shape: 'ring', opacity: 0.4 + r(5) * 0.4,
        x: r(6) * box.w + Math.sin(TAU * ((0.15 + r(4) * 0.3) * t + r(8))) * (10 + r(3) * 20),
        y: box.h + margin - wrap(r(7) * span + (30 + r(2) * 60) * t, span),
      };
    case 'dust':
      return {
        ...base, size: 1.5 + r(1) * 3, shape: 'circle',
        opacity: (0.2 + r(3) * 0.4) * (0.7 + 0.3 * Math.sin(TAU * (0.1 * t + r(8)))),
        x: wrap(r(6) * box.w + Math.sin(TAU * (0.05 * t + r(4))) * 30, box.w),
        y: box.h - wrap(r(7) * box.h + (5 + r(2) * 10) * t, box.h),
      };
    case 'sparkles': {
      const twinkle = 0.5 + 0.5 * Math.sin(TAU * ((0.3 + r(2) * 0.7) * t + r(8)));
      return { ...base, size: (12 + r(1) * 28) * (0.4 + 0.6 * twinkle), shape: 'star', opacity: twinkle ** 1.5, x: r(6) * box.w, y: r(7) * box.h };
    }
    case 'stars': {
      const twinkle = 0.5 + 0.5 * Math.sin(TAU * ((0.15 + r(2) * 0.5) * t + r(8)));
      return { ...base, size: 1.5 + r(1) * 3.5, shape: 'circle', opacity: 0.3 + 0.7 * twinkle, x: r(6) * box.w, y: r(7) * box.h };
    }
    case 'embers': {
      const life = 3 + r(2) * 3; // detik naik dari bawah sampai padam
      const age = (((t / life + r(7)) % 1) + 1) % 1;
      const flicker = 0.75 + 0.25 * Math.sin(TAU * ((0.5 + r(3) * 0.5) * t + r(8)));
      return {
        // Muncul perlahan (age → 0) dan padam di puncak (age → 1): tidak ada "pop" saat partikel dilahirkan ulang.
        ...base, size: 2 + r(1) * 3.5, shape: 'circle', opacity: Math.min(1, age / 0.12) * (1 - age) ** 1.4 * flicker,
        x: r(6) * box.w + Math.sin(TAU * ((0.25 + r(4) * 0.4) * t + r(9))) * (20 + r(5) * 35) * (0.4 + age),
        y: box.h + margin - age * (box.h + margin * 2) * (0.55 + r(10) * 0.4),
      };
    }
    case 'ash':
      return {
        ...base, size: 2 + r(1) * 3.5, height: (2 + r(1) * 3.5) * 0.6, shape: 'rect', opacity: 0.25 + r(5) * 0.4,
        x: r(6) * box.w + Math.sin(TAU * ((0.1 + r(4) * 0.2) * t + r(8))) * (25 + r(3) * 40),
        y: wrap(r(7) * span + (14 + r(2) * 24) * t, span) - margin,
        rotation: r(9) * 360 + (20 + r(11) * 60) * t,
      };
    case 'fireflies': {
      const pulse = 0.5 + 0.5 * Math.sin(TAU * ((0.2 + r(2) * 0.35) * t + r(8)));
      return {
        ...base, size: 3 + r(1) * 3.5, shape: 'circle', opacity: 0.1 + 0.9 * pulse ** 2,
        x: r(6) * box.w + Math.sin(TAU * ((0.07 + r(4) * 0.1) * t + r(9))) * (30 + r(3) * 50),
        y: r(7) * box.h + Math.sin(TAU * ((0.09 + r(5) * 0.12) * t + r(10))) * (20 + r(12) * 35),
      };
    }
    case 'petals': {
      const sway = Math.sin(TAU * ((0.18 + r(4) * 0.25) * t + r(8)));
      const size = 8 + r(1) * 7;
      return {
        ...base, size, height: size * 0.55, shape: 'petal', opacity: 0.7 + r(5) * 0.3,
        x: r(6) * box.w + sway * (40 + r(3) * 50),
        y: wrap(r(7) * span + (26 + r(2) * 30) * t, span) - margin,
        rotation: sway * 55 + r(9) * 60 + (30 + r(11) * 50) * t * 0.3,
      };
    }
    case 'rain': {
      const speed = 520 + r(2) * 300;
      return {
        ...base, size: 1.4 + r(1) * 0.8, height: 18 + r(3) * 16, shape: 'line', opacity: 0.22 + r(5) * 0.3,
        x: wrap(r(6) * (box.w + 160) - 80 - speed * 0.2 * t, box.w + 160) - 80,
        y: wrap(r(7) * span + speed * t, span) - margin,
        rotation: 12,
      };
    }
  }
}
