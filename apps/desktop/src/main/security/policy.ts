import { pathToFileURL } from 'node:url';

/** Skema yang boleh dibuka di browser sistem. `http:`, `file:`, `javascript:`, `data:` ditolak. */
const EXTERNAL_PROTOCOLS = new Set(['https:']);

export function isAllowedExternalUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (!EXTERNAL_PROTOCOLS.has(url.protocol)) return false;
  // Tolak kredensial di URL (https://user:pass@host) yang sering dipakai untuk mengelabui.
  if (url.username !== '' || url.password !== '') return false;
  return url.hostname !== '';
}

export interface NavigationContext {
  /** Origin dev server (mode `dev`), mis. `http://localhost:5173`. */
  devOrigin?: string | undefined;
  /** Folder hasil build renderer; navigasi file:// hanya boleh di dalamnya. */
  appFileRoot: string;
}

/** Apakah `raw` masih bagian dari aplikasi sendiri (boleh dinavigasi oleh jendela aplikasi). */
export function isAppNavigation(raw: string, ctx: NavigationContext): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol === 'file:') {
    const root = decodeURIComponent(pathToFileURL(ctx.appFileRoot).pathname).replace(/\/?$/, '/');
    const path = decodeURIComponent(url.pathname);
    return path.startsWith(root) && !path.includes('/../');
  }
  return ctx.devOrigin !== undefined && url.origin === ctx.devOrigin;
}

/** Izin perangkat yang boleh diberikan ke renderer. Mikrofon ditambahkan di T-170. */
export const ALLOWED_PERMISSIONS: ReadonlySet<string> = new Set<string>([]);
