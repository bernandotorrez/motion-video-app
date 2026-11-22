import { hash01 } from '../time/noise';

export type ShapeKind = 'rect' | 'circle' | 'ellipse' | 'line' | 'arrow' | 'polygon' | 'star' | 'blob';

export interface ShapeGeometry {
  /** Bagian SVG yang digambar. `path` memakai pathLength=1 agar draw-on seragam. */
  kind: 'rect' | 'ellipse' | 'path' | 'polygon';
  attrs: Record<string, string | number>;
}

const f = (n: number) => String(Math.round(n * 100) / 100);

/** Bintang 5 sudut dalam kotak w×h. */
export function starPoints(w: number, h: number): string {
  const cx = w / 2;
  const cy = h / 2;
  return Array.from({ length: 10 }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? 1 : 0.4;
    return `${f(cx + Math.cos(angle) * (w / 2) * rad)},${f(cy + Math.sin(angle) * (h / 2) * rad)}`;
  }).join(' ');
}

/** Blob organik tertutup: jari-jari tiap titik diacak deterministik dari seed, dihaluskan dengan Catmull-Rom. */
export function blobPath(w: number, h: number, seed: number, salt: number, points = 8): string {
  const cx = w / 2;
  const cy = h / 2;
  const pts = Array.from({ length: points }, (_, i) => {
    const angle = (i / points) * Math.PI * 2;
    const rad = 0.72 + hash01(seed, salt, i) * 0.28;
    return [cx + Math.cos(angle) * (w / 2) * rad, cy + Math.sin(angle) * (h / 2) * rad] as const;
  });
  const at = (i: number) => pts[(i + points) % points]!;
  let d = `M${f(at(0)[0])},${f(at(0)[1])}`;
  for (let i = 0; i < points; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)},${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)},${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])},${f(p2[1])}`;
  }
  return `${d}Z`;
}

export interface ShapeInput {
  shape: ShapeKind;
  /** Ukuran kotak dalam piksel. */
  w: number;
  h: number;
  /** Radius sudut dalam piksel (rect). */
  radius?: number | undefined;
  /** Titik polygon dalam piksel. */
  points?: ReadonlyArray<readonly [number, number]> | undefined;
  seed: number;
  salt: number;
}

export function shapeGeometry(i: ShapeInput): ShapeGeometry {
  const { w, h } = i;
  switch (i.shape) {
    case 'rect':
      return { kind: 'rect', attrs: { x: 0, y: 0, width: f(w), height: f(h), rx: f(i.radius ?? 0), pathLength: 1 } };
    case 'circle': {
      const rad = Math.min(w, h) / 2;
      return { kind: 'ellipse', attrs: { cx: f(w / 2), cy: f(h / 2), rx: f(rad), ry: f(rad), pathLength: 1 } };
    }
    case 'ellipse':
      return { kind: 'ellipse', attrs: { cx: f(w / 2), cy: f(h / 2), rx: f(w / 2), ry: f(h / 2), pathLength: 1 } };
    case 'line':
      return { kind: 'path', attrs: { d: `M0,${f(h / 2)} L${f(w)},${f(h / 2)}`, pathLength: 1 } };
    case 'arrow': {
      const head = Math.min(h, w * 0.3);
      return { kind: 'path', attrs: { d: `M0,${f(h / 2)} L${f(w)},${f(h / 2)} M${f(w - head)},${f(h / 2 - head / 2)} L${f(w)},${f(h / 2)} L${f(w - head)},${f(h / 2 + head / 2)}`, pathLength: 1 } };
    }
    case 'polygon': {
      const pts = i.points && i.points.length >= 3 ? i.points : [[w / 2, 0], [w, h], [0, h]];
      return { kind: 'polygon', attrs: { points: pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' '), pathLength: 1 } };
    }
    case 'star':
      return { kind: 'polygon', attrs: { points: starPoints(w, h), pathLength: 1 } };
    case 'blob':
      return { kind: 'path', attrs: { d: blobPath(w, h, i.seed, i.salt), pathLength: 1 } };
  }
}
