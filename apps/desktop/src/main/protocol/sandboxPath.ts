import { join, normalize, sep } from 'node:path';

/** Runner elemen `code` (spec custom-code-scene §5.3). Murni (tanpa electron) agar bisa diuji. */
export const SANDBOX_SCHEME = 'gerak-sandbox';
export const SANDBOX_HOST = 'runner';
export const SANDBOX_CSP = "default-src 'none'; script-src 'self' 'unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'";

const ALLOWED = /^(index\.html|assets\/[A-Za-z0-9_-]+\.js)$/;

/** Path berkas runner untuk URL `gerak-sandbox://runner/<file>`, atau undefined (→ 404) untuk apa pun selain runner statis. */
export function resolveSandboxFile(raw: string, root: string): string | undefined {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return undefined;
  }
  if (url.protocol !== `${SANDBOX_SCHEME}:` || url.hostname !== SANDBOX_HOST) return undefined;
  let rel: string;
  try {
    rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  } catch {
    return undefined;
  }
  if (!ALLOWED.test(rel)) return undefined;
  const file = normalize(join(root, rel));
  return file.startsWith(normalize(root) + sep) ? file : undefined;
}

export function sandboxHeaders(rel: string): Record<string, string> {
  return {
    'content-type': rel.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8',
    'content-security-policy': SANDBOX_CSP,
    // Dokumen runner berorigin opaque: skrip modulnya lintas-origin dan butuh CORS. Isinya statis dan bukan rahasia.
    'access-control-allow-origin': '*',
    'x-content-type-options': 'nosniff',
  };
}
