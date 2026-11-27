import { ASSET_SCHEME } from '../protocol/assetPath';
import { SANDBOX_HOST, SANDBOX_SCHEME } from '../protocol/sandboxPath';

/**
 * Jendela offscreen render tidak boleh menyentuh jaringan (docs/02 §4): semua permintaan diblokir KECUALI aset proyek
 * (`gerak-asset://`), halaman runtime sendiri (`file://` build, atau origin dev server saat `dev`), serta `data:`/`blob:`
 * (font/gambar bawaan halaman). `http(s)`, `ws(s)`, `ftp` dan skema lain ditolak.
 */
export function isAllowedRenderRequest(raw: string, devOrigin?: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  switch (url.protocol) {
    case `${ASSET_SCHEME}:`:
    case 'file:':
    case 'data:':
    case 'blob:':
      return true;
    case `${SANDBOX_SCHEME}:`:
      return url.hostname === SANDBOX_HOST;
    case 'devtools:':
      return false;
    default:
      return devOrigin !== undefined && url.origin === devOrigin;
  }
}
