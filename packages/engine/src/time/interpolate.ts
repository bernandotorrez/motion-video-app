import type { EasingName } from '@gerak/scene-spec';
import { getEasing } from './easing';

export type Extrapolate = 'clamp' | 'extend' | 'identity';

export interface InterpolateOptions {
  /** Satu easing untuk semua segmen, atau satu per segmen (panjang = input.length - 1). */
  easing?: EasingName | readonly EasingName[];
  extrapolateLeft?: Extrapolate;
  extrapolateRight?: Extrapolate;
}

/**
 * Interpolasi piecewise-linear dengan easing per segmen. `input` harus naik ketat dan sepanjang `output`.
 * Default: nilai di luar rentang dijepit ke ujung (clamp).
 */
export function interpolate(
  value: number,
  input: readonly number[],
  output: readonly number[],
  options: InterpolateOptions = {},
): number {
  if (input.length < 2 || input.length !== output.length) throw new RangeError('interpolate: input dan output harus sepanjang sama dan minimal 2');
  for (let i = 0; i < input.length; i++) {
    if (!Number.isFinite(input[i]) || !Number.isFinite(output[i])) throw new RangeError('interpolate: nilai harus berhingga');
    if (i > 0 && input[i]! <= input[i - 1]!) throw new RangeError('interpolate: input harus naik ketat');
  }
  const { extrapolateLeft = 'clamp', extrapolateRight = 'clamp' } = options;
  const last = input.length - 1;

  if (value < input[0]!) {
    if (extrapolateLeft === 'identity') return value;
    if (extrapolateLeft === 'clamp') return output[0]!;
  } else if (value > input[last]!) {
    if (extrapolateRight === 'identity') return value;
    if (extrapolateRight === 'clamp') return output[last]!;
  }

  // Pilih segmen; di luar rentang (mode extend) pakai segmen ujung.
  let seg = 0;
  while (seg < last - 1 && value >= input[seg + 1]!) seg++;
  const [x0, x1, y0, y1] = [input[seg]!, input[seg + 1]!, output[seg]!, output[seg + 1]!];

  const easings = options.easing;
  const name = Array.isArray(easings) ? (easings as readonly EasingName[])[seg] : (easings as EasingName | undefined);
  const raw = (value - x0) / (x1 - x0);
  // Pada mode extend (raw di luar 0..1) easing dilewati agar ekstrapolasi tetap linear.
  const t = name && raw >= 0 && raw <= 1 ? getEasing(name)(raw) : raw;
  return y0 + (y1 - y0) * t;
}

const HEX = /^#([0-9a-f]{6})$/i;

/** Interpolasi warna hex #RRGGBB di ruang sRGB (cukup untuk transisi warna elemen). */
export function interpolateColor(from: string, to: string, t: number): string {
  const a = HEX.exec(from)?.[1];
  const b = HEX.exec(to)?.[1];
  if (!a || !b) throw new RangeError(`interpolateColor: warna harus #RRGGBB (diterima ${from}, ${to})`);
  const k = Math.min(1, Math.max(0, t));
  const out = [0, 2, 4].map((i) => {
    const x = parseInt(a.slice(i, i + 2), 16);
    const y = parseInt(b.slice(i, i + 2), 16);
    return Math.round(x + (y - x) * k).toString(16).padStart(2, '0');
  });
  return `#${out.join('').toUpperCase()}`;
}
