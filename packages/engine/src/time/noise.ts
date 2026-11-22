/**
 * Acak dan noise DETERMINISTIK dari seed (tanpa Math.random). Semua fungsi murni: hasil hanya bergantung
 * pada argumen, sehingga partikel/goyangan identik di preview, render, dan setelah seek.
 */

/** PRNG Mulberry32: urutan float [0,1) dari seed. Stateful, untuk membangkitkan banyak nilai sekaligus. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Finalizer murmur3: mengacak semua bit sebuah bilangan 32-bit. */
function mix(value: number): number {
  let h = value | 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Hash 32-bit dari seed + bilangan bulat. Seed diacak DULU sebelum digabung dengan nilai, sehingga
 * (seed=1, nilai=2) dan (seed=2, nilai=1) tidak bertabrakan (XOR langsung akan menghasilkan hash sama).
 */
export function hashInts(seed: number, ...values: number[]): number {
  let h = mix(seed ^ 0x9e3779b9);
  for (const v of values) h = mix((h + mix((v | 0) + 0x7f4a7c15)) | 0);
  return h;
}

/** Float stateless [0,1) dari seed + indeks (mis. partikel ke-i, atribut ke-j). */
export const hash01 = (seed: number, ...values: number[]): number => hashInts(seed, ...values) / 4294967296;

const fade = (t: number) => t * t * (3 - 2 * t);

/** Value noise 1D halus, hasil dalam [-1, 1]. `x` kontinu (mis. frame × kecepatan). */
export function noise1D(seed: number, x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = hash01(seed, i) * 2 - 1;
  const b = hash01(seed, i + 1) * 2 - 1;
  return a + (b - a) * fade(f);
}

/** Value noise 2D halus, hasil dalam [-1, 1]. */
export function noise2D(seed: number, x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = fade(x - xi);
  const fy = fade(y - yi);
  const v = (dx: number, dy: number) => hash01(seed, xi + dx, yi + dy) * 2 - 1;
  const top = v(0, 0) + (v(1, 0) - v(0, 0)) * fx;
  const bottom = v(0, 1) + (v(1, 1) - v(0, 1)) * fx;
  return top + (bottom - top) * fy;
}

/** Hash string (FNV-1a) → bilangan bulat 32-bit; dipakai untuk menurunkan `salt` per elemen dari id-nya. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
