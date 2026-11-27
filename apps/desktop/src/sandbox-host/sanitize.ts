import DOMPurify from 'dompurify';
import { installSvgHooks, SVG_FORBID_TAGS, SVG_SANITIZE_CONFIG } from '../shared/svgSanitize';

let purify: ReturnType<typeof DOMPurify> | undefined;

/**
 * Membersihkan markup svg hasil `draw()` elemen code dengan DOMPurify (profil & hook yang sama dengan impor SVG,
 * spec custom-code-scene §5.3). Dibungkus `<svg>` agar parser tidak bisa "keluar" ke HTML; yang dikembalikan hanya isinya.
 */
export function sanitizeCodeSvg(markup: string): string {
  purify ??= (() => {
    const p = DOMPurify(window);
    installSvgHooks(p as never);
    return p;
  })();
  const out = String(
    purify.sanitize(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`, {
      ...SVG_SANITIZE_CONFIG,
      FORBID_TAGS: [...SVG_FORBID_TAGS],
      FORBID_ATTR: [...SVG_SANITIZE_CONFIG.FORBID_ATTR],
      USE_PROFILES: { ...SVG_SANITIZE_CONFIG.USE_PROFILES },
    }),
  ).trim();
  const inner = /^<svg\b[^>]*>([\s\S]*)<\/svg>$/i.exec(out);
  return inner ? inner[1]! : '';
}
