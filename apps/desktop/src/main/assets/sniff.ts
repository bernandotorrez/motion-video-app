/** Jenis berkas aset yang boleh diimpor, ditentukan dari ISI (bukan ekstensi nama berkas). */
export type Sniffed =
  | { kind: 'image'; ext: 'png' | 'jpg' | 'webp' | 'gif' }
  | { kind: 'svg'; ext: 'svg' }
  | { kind: 'lottie'; ext: 'json' }
  | { kind: 'font'; ext: 'ttf' | 'otf' | 'woff' | 'woff2' }
  | { kind: 'audio'; ext: 'wav' | 'mp3' };

/** Membuang BOM UTF-8 di awal teks (ditulis dengan kode karakter agar lolos aturan lint spasi tak lazim). */
const stripBom = (t: string) => (t.charCodeAt(0) === 0xfeff ? t.slice(1) : t);
const decode = (bytes: Uint8Array, limit = bytes.length) => stripBom(new TextDecoder('utf-8').decode(bytes.subarray(0, limit)));

const startsWith = (b: Uint8Array, sig: readonly number[], at = 0) => sig.every((v, i) => b[at + i] === v);
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

/** Mengenali SVG: teks yang setelah BOM/prolog XML/komentar/DOCTYPE diawali `<svg`. */
function looksLikeSvg(bytes: Uint8Array): boolean {
  const head = decode(bytes, 4096);
  const stripped = head
    .replace(/^\s+/, '')
    .replace(/^(?:<\?xml[\s\S]*?\?>\s*|<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)+/i, '');
  return /^<svg[\s>]/i.test(stripped);
}

function looksLikeLottie(bytes: Uint8Array): boolean {
  try {
    const json: unknown = JSON.parse(decode(bytes));
    if (typeof json !== 'object' || json === null) return false;
    const o = json as Record<string, unknown>;
    return Array.isArray(o['layers']) && typeof o['fr'] === 'number' && typeof o['op'] === 'number';
  } catch {
    return false;
  }
}

export function sniff(bytes: Uint8Array): Sniffed | undefined {
  if (bytes.length < 4) return undefined;
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: 'image', ext: 'png' };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { kind: 'image', ext: 'jpg' };
  if (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a') return { kind: 'image', ext: 'gif' };
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return { kind: 'image', ext: 'webp' };
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WAVE') return { kind: 'audio', ext: 'wav' };
  if (ascii(bytes, 0, 3) === 'ID3' || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)) return { kind: 'audio', ext: 'mp3' };
  if (ascii(bytes, 0, 4) === 'wOF2') return { kind: 'font', ext: 'woff2' };
  if (ascii(bytes, 0, 4) === 'wOFF') return { kind: 'font', ext: 'woff' };
  if (ascii(bytes, 0, 4) === 'OTTO') return { kind: 'font', ext: 'otf' };
  if (startsWith(bytes, [0x00, 0x01, 0x00, 0x00]) || ascii(bytes, 0, 4) === 'true') return { kind: 'font', ext: 'ttf' };
  if (looksLikeSvg(bytes)) return { kind: 'svg', ext: 'svg' };
  if (looksLikeLottie(bytes)) return { kind: 'lottie', ext: 'json' };
  return undefined;
}

/** Batas ukuran per jenis (byte). */
export const SIZE_LIMITS: Record<Sniffed['kind'], number> = {
  image: 25 * 1024 * 1024,
  svg: 2 * 1024 * 1024,
  lottie: 10 * 1024 * 1024,
  font: 10 * 1024 * 1024,
  audio: 50 * 1024 * 1024,
};
export const MAX_IMPORT_BYTES = Math.max(...Object.values(SIZE_LIMITS));

/** Lottie yang memuat sumber luar (`u`/`p` http, file, //) akan mengunduh saat render: ditolak. */
export function lottieHasExternalAssets(bytes: Uint8Array): boolean {
  const json = JSON.parse(decode(bytes)) as { assets?: { u?: unknown; p?: unknown }[] };
  return (json.assets ?? []).some((a) => {
    const p = typeof a.p === 'string' ? a.p : '';
    const u = typeof a.u === 'string' ? a.u : '';
    if (p.startsWith('data:')) return false;
    return /^(https?:|file:|\/\/)/i.test(p) || /^(https?:|file:|\/\/)/i.test(u);
  });
}
