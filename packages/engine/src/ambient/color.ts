const clampByte = (n: number) => Math.min(255, Math.max(0, Math.round(n)));
const parse = (hex: string): [number, number, number] | undefined => {
  const m = /^#([0-9a-f]{6})/i.exec(hex.trim());
  if (!m) return undefined;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Campuran linear dua warna hex (`t` = bobot `b`); warna yang tak bisa dibaca dikembalikan apa adanya (`a`). */
export function mixHex(a: string, b: string, t: number): string {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return a;
  const k = Math.min(1, Math.max(0, t));
  return `#${[0, 1, 2].map((i) => clampByte(x[i]! * (1 - k) + y[i]! * k).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
