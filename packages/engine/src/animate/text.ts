/**
 * Kemajuan satu unit teks (karakter/kata ke-`index` dari `count`) saat teks terungkap bertahap.
 * `p` = kemajuan total 0..1. Unit terungkap berurutan; unit yang sedang muncul punya kemajuan parsial
 * (dipakai untuk fade/offset per unit pada word-by-word dan char-cascade).
 */
export function revealProgress(index: number, count: number, p: number): number {
  if (count <= 0) return 1;
  return Math.min(1, Math.max(0, p * count - index));
}
