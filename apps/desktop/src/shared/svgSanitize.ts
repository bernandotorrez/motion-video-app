/**
 * Aturan sanitasi SVG yang dipakai SAMA di main (jsdom, saat impor) dan renderer (DOM asli, saat menggambar
 * SVG dari AI), supaya hasil keduanya identik (docs/02 §9). SVG hanya boleh berupa data gambar: tanpa skrip,
 * penangan peristiwa, elemen yang memuat dokumen lain, animasi SMIL yang bisa mengubah atribut `href`, ataupun
 * rujukan ke sumber luar.
 */

/** Bagian DOMPurify yang dipakai (struktural: paket ini tidak boleh mengimpor dependensi). */
export interface DomPurifyLike {
  sanitize(dirty: string, config: Record<string, unknown>): string | { toString(): string };
  addHook(name: 'uponSanitizeAttribute', hook: (node: unknown, data: AttributeHookData) => void): void;
}
export interface AttributeHookData {
  attrName: string;
  attrValue: string;
  keepAttr: boolean;
}

export const SVG_FORBID_TAGS = [
  'script', 'style', 'foreignObject', 'iframe', 'object', 'embed', 'audio', 'video', 'canvas',
  // SMIL dapat menimpa atribut (mis. `<set attributeName="href" to="javascript:…">`); animasi dikerjakan engine.
  'animate', 'animateMotion', 'animateTransform', 'set', 'discard',
] as const;

export const SVG_SANITIZE_CONFIG = {
  USE_PROFILES: { svg: true, svgFilters: true },
  FORBID_TAGS: [...SVG_FORBID_TAGS],
  FORBID_ATTR: ['target', 'formaction'],
  KEEP_CONTENT: false,
  RETURN_DOM: false,
  RETURN_DOM_FRAGMENT: false,
} as const;

const FRAGMENT_ONLY = /^\s*#/;
/** `url(` yang bukan rujukan fragmen internal (`url(#grad)`), `@import`, `expression(`, atau skema skrip. */
const EXTERNAL_REFERENCE = /url\(\s*(?!['"]?\s*#)|@import|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html/i;

/** Memasang hook: hanya rujukan `#fragment` yang boleh; selebihnya atribut dibuang. */
export function installSvgHooks(purify: DomPurifyLike): void {
  purify.addHook('uponSanitizeAttribute', (_node, data) => {
    const name = data.attrName.toLowerCase();
    if (name === 'href' || name === 'xlink:href') {
      if (!FRAGMENT_ONLY.test(data.attrValue)) data.keepAttr = false;
      return;
    }
    if (EXTERNAL_REFERENCE.test(data.attrValue)) data.keepAttr = false;
  });
}

export class UnsafeSvgError extends Error {}

/** Membersihkan markup SVG; melempar bila hasilnya bukan dokumen `<svg>`. */
export function sanitizeSvgWith(purify: DomPurifyLike, markup: string): string {
  let out = String(purify.sanitize(markup, { ...SVG_SANITIZE_CONFIG, FORBID_TAGS: [...SVG_FORBID_TAGS], FORBID_ATTR: [...SVG_SANITIZE_CONFIG.FORBID_ATTR], USE_PROFILES: { ...SVG_SANITIZE_CONFIG.USE_PROFILES } })).trim();
  if (!/^<svg[\s>]/i.test(out)) throw new UnsafeSvgError('Hasil sanitasi bukan elemen <svg>');
  // Parser HTML tidak menambah xmlns; tanpa ini berkas tidak bisa dimuat sebagai gambar mandiri.
  if (!/^<svg[^>]*\sxmlns=/i.test(out)) out = out.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return out;
}
