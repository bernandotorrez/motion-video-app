export interface SpringConfig {
  /** Kekakuan pegas (k). Default 100. */
  stiffness?: number;
  /** Redaman (c). Default 10. */
  damping?: number;
  /** Massa (m). Default 1. */
  mass?: number;
  from?: number;
  to?: number;
}

/**
 * Posisi pegas pada `frame`, dihitung dengan rumus tertutup (bukan simulasi bertahap) sehingga hasilnya
 * murni fungsi dari frame: aman di-seek maju-mundur dan identik di preview dan render.
 * Mulai diam di `from`, menuju `to`. Redaman kurang → overshoot; kritis/lebih → tanpa overshoot.
 */
export function spring(frame: number, fps: number, config: SpringConfig = {}): number {
  const { stiffness: k = 100, damping: c = 10, mass: m = 1, from = 0, to = 1 } = config;
  if (!(k > 0) || !(m > 0) || !(c >= 0) || !(fps > 0)) throw new RangeError('spring: stiffness, mass, fps harus > 0 dan damping ≥ 0');
  const t = frame / fps;
  if (t <= 0) return from;

  const w0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  let progress: number;
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    progress = 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
  } else if (zeta === 1) {
    progress = 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  } else {
    const s = Math.sqrt(zeta * zeta - 1);
    const r1 = -w0 * (zeta - s);
    const r2 = -w0 * (zeta + s);
    progress = 1 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1);
  }
  return from + (to - from) * progress;
}

/** Frame pertama setelah pegas menetap (selisih ke `to` < `threshold`, default 0,1% dari jarak). */
export function springSettleFrame(fps: number, config: SpringConfig = {}, threshold = 0.001, maxSeconds = 20): number {
  const { from = 0, to = 1 } = config;
  const span = Math.abs(to - from) || 1;
  const last = Math.ceil(maxSeconds * fps);
  // Cari dari belakang: frame terakhir yang MASIH di luar ambang → settle = frame berikutnya.
  for (let f = last; f >= 0; f--) {
    if (Math.abs(spring(f, fps, config) - to) / span > threshold) return Math.min(f + 1, last);
  }
  return 0;
}
