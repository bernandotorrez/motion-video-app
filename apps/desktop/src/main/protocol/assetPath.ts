import { existsSync, realpathSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';

export const ASSET_SCHEME = 'gerak-asset';

export type AssetResolution =
  | { ok: true; file: string }
  | { ok: false; status: 400 | 403 | 404; reason: string };

/**
 * Memetakan `gerak-asset://<rootId>/<path>` ke berkas nyata, dengan jaminan hasilnya selalu berada di
 * dalam folder root yang terdaftar (folder proyek/tema). Menolak traversal (`..`, `%2e%2e`, `..%2f`,
 * backslash, byte null) dan symlink yang mengarah keluar root.
 */
export function resolveAssetPath(rawUrl: string, roots: ReadonlyMap<string, string>): AssetResolution {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { ok: false, status: 400, reason: 'URL tidak valid' };
  }
  if (url.protocol !== `${ASSET_SCHEME}:`) return { ok: false, status: 400, reason: 'skema salah' };

  const rootDir = roots.get(url.hostname);
  if (!rootDir) return { ok: false, status: 404, reason: 'root tidak dikenal' };

  let relative: string;
  try {
    relative = decodeURIComponent(url.pathname);
  } catch {
    return { ok: false, status: 400, reason: 'encoding path tidak valid' };
  }
  if (relative.includes('\0') || relative.includes('\\')) {
    return { ok: false, status: 403, reason: 'karakter terlarang di path' };
  }
  const segments = relative.split('/').filter((s) => s !== '');
  if (segments.some((s) => s === '..' || s === '.')) {
    return { ok: false, status: 403, reason: 'path traversal' };
  }
  if (segments.length === 0) return { ok: false, status: 404, reason: 'path kosong' };

  let rootReal: string;
  try {
    rootReal = realpathSync(rootDir);
  } catch {
    return { ok: false, status: 404, reason: 'folder root tidak ada' };
  }
  const candidate = resolve(rootReal, ...segments);
  if (!candidate.startsWith(rootReal + sep)) return { ok: false, status: 403, reason: 'di luar root' };
  if (!existsSync(candidate)) return { ok: false, status: 404, reason: 'berkas tidak ada' };

  const real = realpathSync(candidate); // ikuti symlink, lalu periksa ulang
  if (!real.startsWith(rootReal + sep)) return { ok: false, status: 403, reason: 'symlink keluar root' };
  if (!statSync(real).isFile()) return { ok: false, status: 404, reason: 'bukan berkas' };
  return { ok: true, file: real };
}
