/**
 * Geometri rute perjalanan (docs/03 `route`): kurva Catmull-Rom seragam melalui titik-titik (≥ 3 titik; 2 titik =
 * garis lurus), diubah ke segmen Bézier kubik. Panjang busur dan posisi/tangen pada kemajuan `p` dihitung dari
 * sampel rapat kurva yang SAMA dengan yang digambar, sehingga `traveler` tepat berada di garis. Murni (tanpa DOM).
 */
export type Pt = readonly [number, number];

export interface Sample {
  x: number;
  y: number;
  /** Panjang busur kumulatif dari titik awal. */
  len: number;
}

export interface Bezier {
  p0: Pt;
  c1: Pt;
  c2: Pt;
  p1: Pt;
}

export interface RouteGeometry {
  segments: readonly Bezier[];
  samples: readonly Sample[];
  length: number;
  /** Titik (dan arah singgung, derajat) pada kemajuan `p` (0..1) sepanjang busur. */
  pointAt(p: number): { x: number; y: number; angle: number };
  /** Atribut `d` path penuh (p ≥ 1) atau dipotong sampai kemajuan `p` (poligaris rapat). Koordinat dikali `scale`. */
  pathUpTo(p: number, scale: number): string;
}

const SAMPLES_PER_SEGMENT = 48;
const r = (n: number) => Math.round(n * 1e3) / 1e3;

export function toBeziers(points: readonly Pt[], smooth = true): Bezier[] {
  if (points.length < 2) return [];
  const out: Bezier[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    if (!smooth || points.length === 2) {
      out.push({ p0: p1, c1: [p1[0] + (p2[0] - p1[0]) / 3, p1[1] + (p2[1] - p1[1]) / 3], c2: [p1[0] + (2 * (p2[0] - p1[0])) / 3, p1[1] + (2 * (p2[1] - p1[1])) / 3], p1: p2 });
      continue;
    }
    const p0 = points[i - 1] ?? p1;
    const p3 = points[i + 2] ?? p2;
    out.push({
      p0: p1,
      c1: [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6],
      c2: [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6],
      p1: p2,
    });
  }
  return out;
}

export const bezierPoint = (b: Bezier, t: number): { x: number; y: number } => {
  const u = 1 - t;
  const a = u * u * u;
  const c = 3 * u * u * t;
  const d = 3 * u * t * t;
  const e = t * t * t;
  return { x: a * b.p0[0] + c * b.c1[0] + d * b.c2[0] + e * b.p1[0], y: a * b.p0[1] + c * b.c1[1] + d * b.c2[1] + e * b.p1[1] };
};

export function routeGeometry(points: readonly Pt[], smooth = true): RouteGeometry {
  const segments = toBeziers(points, smooth);
  const samples: Sample[] = [];
  let len = 0;
  segments.forEach((b, si) => {
    for (let k = si === 0 ? 0 : 1; k <= SAMPLES_PER_SEGMENT; k += 1) {
      const pt = bezierPoint(b, k / SAMPLES_PER_SEGMENT);
      const prev = samples.at(-1);
      if (prev) len += Math.hypot(pt.x - prev.x, pt.y - prev.y);
      samples.push({ x: pt.x, y: pt.y, len });
    }
  });
  const length = len;

  const locate = (p: number) => {
    const target = Math.min(1, Math.max(0, p)) * length;
    let lo = 0;
    let hi = samples.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (samples[mid]!.len <= target) lo = mid;
      else hi = mid;
    }
    return { lo, hi, target };
  };

  return {
    segments,
    samples,
    length,
    pointAt(p) {
      if (samples.length === 0) return { x: 0, y: 0, angle: 0 };
      if (samples.length === 1 || length < 1e-9) return { x: samples[0]!.x, y: samples[0]!.y, angle: 0 };
      const { lo, hi, target } = locate(p);
      const a = samples[lo]!;
      const b = samples[hi]!;
      const span = b.len - a.len;
      const t = span > 0 ? (target - a.len) / span : 0;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    },
    pathUpTo(p, scale) {
      if (segments.length === 0) return '';
      const f = (n: number) => r(n * scale);
      if (p >= 1) {
        const start = segments[0]!.p0;
        return [`M${f(start[0])} ${f(start[1])}`, ...segments.map((b) => `C${f(b.c1[0])} ${f(b.c1[1])} ${f(b.c2[0])} ${f(b.c2[1])} ${f(b.p1[0])} ${f(b.p1[1])}`)].join(' ');
      }
      const { lo } = locate(p);
      const end = this.pointAt(p);
      const body = samples.slice(1, lo + 1).map((s) => `L${f(s.x)} ${f(s.y)}`);
      return [`M${f(samples[0]!.x)} ${f(samples[0]!.y)}`, ...body, `L${f(end.x)} ${f(end.y)}`].join(' ');
    },
  };
}
