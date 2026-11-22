import { noise1D } from '../time/noise';

export const PART_PRESETS = ['sway', 'bob', 'spin', 'flap', 'blink', 'flicker', 'wave'] as const;
export type PartPreset = (typeof PART_PRESETS)[number];

export interface PartMotionSpec {
  preset: PartPreset;
  amplitude: number;
  /** Siklus per detik. */
  speed: number;
  /** Pergeseran fase dalam siklus (0,25 = seperempat putaran). */
  phase?: number | undefined;
}

export interface PartPose {
  /** Nilai properti CSS `transform` (kosong = tanpa transformasi). */
  transform: string;
  /** 1 = tidak berubah. */
  opacity: number;
}

/** Batas aman kedip WCAG 2.3.1: `flicker` tidak pernah lebih cepat dari 3 Hz, berapa pun `speed`. */
export const FLICKER_MAX_HZ = 3;

const TAU = Math.PI * 2;
const r = (n: number) => Math.round(n * 1e4) / 1e4;

/** Lama mata menutup pada satu kedipan (detik). */
export const BLINK_SECONDS = 0.12;

/**
 * Pose satu bagian pada waktu `t` (detik sejak elemen mulai). Fungsi murni: tanpa Math.random/Date.now.
 *   φ = 2π(speed·t + phase)
 *   sway  : rotate(A·(sin φ + 0,22·sin(2φ − 0,8)) / 1,22)°  — harmonik kedua tertinggal = follow-through
 *   bob   : translateY(A·sin φ) unit kanvas
 *   spin  : rotate(360·(speed·t + phase))° terus-menerus (amplitude tidak dipakai)
 *   flap  : rotate(A·(0,8·sin φ + 0,2·sin 3φ))° — kepakan cepat
 *   blink : scaleY(1 − min(1, A/100)·pulse) setiap 1/speed detik, menutup BLINK_SECONDS
 *   flicker: opacity 1 − min(1, A/100)·noise (laju ≤ 3 Hz)
 *   wave  : rotate(A·sin φ)° + skewX(0,5A·sin(φ − 0,9))° — bendera/daun berkibar
 * `unit` = piksel per unit kanvas (untuk bob).
 */
export function partPose(spec: PartMotionSpec, t: number, unit: number, seed = 0): PartPose {
  const phase = spec.phase ?? 0;
  const phi = TAU * (spec.speed * t + phase);
  const A = spec.amplitude;
  switch (spec.preset) {
    case 'sway':
      return { transform: `rotate(${r((A * (Math.sin(phi) + 0.22 * Math.sin(2 * phi - 0.8))) / 1.22)}deg)`, opacity: 1 };
    case 'bob':
      return { transform: `translateY(${r(A * Math.sin(phi) * unit)}px)`, opacity: 1 };
    case 'spin':
      return { transform: `rotate(${r(360 * (spec.speed * t + phase))}deg)`, opacity: 1 };
    case 'flap':
      return { transform: `rotate(${r(A * (0.8 * Math.sin(phi) + 0.2 * Math.sin(3 * phi)))}deg)`, opacity: 1 };
    case 'blink': {
      const period = 1 / Math.max(spec.speed, 0.05);
      const tau = (((t + phase * period) % period) + period) % period;
      const closure = tau < BLINK_SECONDS ? Math.sin((Math.PI * tau) / BLINK_SECONDS) : 0;
      const depth = Math.min(1, Math.max(0, A / 100));
      return { transform: closure > 0 ? `scaleY(${r(1 - depth * closure)})` : '', opacity: 1 };
    }
    case 'flicker': {
      const hz = Math.min(Math.max(spec.speed, 0), FLICKER_MAX_HZ);
      const n = (noise1D(seed, t * hz + phase * 7) + 1) / 2; // 0..1
      return { transform: '', opacity: r(1 - Math.min(1, Math.max(0, A / 100)) * n) };
    }
    case 'wave':
      return { transform: `rotate(${r(A * Math.sin(phi))}deg) skewX(${r(0.5 * A * Math.sin(phi - 0.9))}deg)`, opacity: 1 };
  }
}
