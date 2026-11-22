import type { EasingName, NAMED_EASINGS } from '@gerak/scene-spec';

/** Fungsi easing: terima kemajuan 0..1, hasilkan kemajuan terkurva (boleh melampaui 0..1 untuk overshoot). */
export type EasingFn = (t: number) => number;

const C1 = 1.70158;
const C2 = C1 * 1.525;
const C3 = C1 + 1;
const C4 = (2 * Math.PI) / 3;

const bounceOut: EasingFn = (t) => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
};

/**
 * Pegas sebagai kurva easing (bentuk tertutup, tanpa simulasi): osilator teredam dengan rasio redaman
 * `zeta`, dinormalkan agar settle di t=1 (selubung ≤ 0,1%). Selisih akhir dikoreksi linear agar f(1)=1 tepat.
 */
function springEasing(zeta: number): EasingFn {
  const omega = Math.log(1000) / zeta; // e^(-zeta*omega) = 0,001 di t = 1
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const raw = (t: number) => 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
  const residual = 1 - raw(1);
  return (t) => raw(t) + residual * t;
}

type Named = Exclude<EasingName, `cubic-bezier(${string}`>;

const NAMED: Record<(typeof NAMED_EASINGS)[number], EasingFn> = {
  linear: (t) => t,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  easeInCubic: (t) => t ** 3,
  easeOutCubic: (t) => 1 - (1 - t) ** 3,
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  easeOutQuart: (t) => 1 - (1 - t) ** 4,
  easeInOutQuart: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2),
  easeOutExpo: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  easeInOutExpo: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2),
  easeOutBack: (t) => 1 + C3 * (t - 1) ** 3 + C1 * (t - 1) ** 2,
  easeInOutBack: (t) =>
    t < 0.5 ? ((2 * t) ** 2 * ((C2 + 1) * 2 * t - C2)) / 2 : ((2 * t - 2) ** 2 * ((C2 + 1) * (t * 2 - 2) + C2) + 2) / 2,
  easeOutElastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * C4) + 1),
  easeOutBounce: bounceOut,
  easeInOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  'spring-soft': springEasing(0.85),
  'spring-snappy': springEasing(0.7),
  'spring-bouncy': springEasing(0.35),
};

// ---------- cubic-bezier ----------
const BEZIER = /^cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/;

/** Kurva Bezier kubik CSS: titik kontrol (0,0), (x1,y1), (x2,y2), (1,1). Mencari t untuk x lewat Newton + bisection. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): EasingFn {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x;
      if (Math.abs(err) < 1e-7) return sampleY(t);
      const slope = slopeX(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= err / slope;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 40; i++) {
      const v = sampleX(t);
      if (Math.abs(v - x) < 1e-7) break;
      if (v < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sampleY(t);
  };
}

const cache = new Map<string, EasingFn>();

/** Mengubah nama easing (bawaan atau `cubic-bezier(...)`) menjadi fungsi. Melempar bila tidak dikenal. */
export function getEasing(name: EasingName): EasingFn {
  const cached = cache.get(name);
  if (cached) return cached;
  let fn: EasingFn | undefined = (NAMED as Record<string, EasingFn>)[name as Named];
  if (!fn) {
    const m = BEZIER.exec(name);
    if (m) fn = cubicBezier(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]));
  }
  if (!fn) throw new RangeError(`Easing tidak dikenal: ${name}`);
  cache.set(name, fn);
  return fn;
}
