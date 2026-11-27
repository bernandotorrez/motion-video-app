import { pathToFileURL } from 'node:url';
import { net, protocol, type Session } from 'electron';
import { logger } from '../logging/logger';
import { getAssetRoots } from './assetRoots';
import { ASSET_SCHEME, resolveAssetPath } from './assetPath';
import { SANDBOX_PRIVILEGES } from './sandboxProtocol';

/** WAJIB dipanggil sebelum event `ready`. Semua scheme aplikasi didaftarkan sekaligus (panggilan berikutnya menimpa yang lama). */
export function registerAssetScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: ASSET_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true },
    },
    SANDBOX_PRIVILEGES,
  ]);
}

/** Melayani `gerak-asset://` (gambar, audio, Lottie, font proyek) hanya dari root terdaftar. */
export function installAssetProtocol(): void {
  protocol.handle(ASSET_SCHEME, assetProtocolHandler);
}

/** Session lain (mis. jendela offscreen render dengan partisi sendiri) perlu pemasangan terpisah: handler tidak diwarisi. */
export function installAssetProtocolOn(ses: Session): void {
  ses.protocol.handle(ASSET_SCHEME, assetProtocolHandler);
}

async function assetProtocolHandler(request: Request): Promise<Response> {
  const resolved = resolveAssetPath(request.url, getAssetRoots());
  if (!resolved.ok) {
    if (resolved.status === 403) logger.warn('[asset] permintaan ditolak', resolved.reason);
    return new Response(resolved.reason, { status: resolved.status });
  }
  // Teruskan header (Range) agar audio/video bisa di-seek; tipe MIME ditentukan dari ekstensi berkas.
  const upstream = await net.fetch(pathToFileURL(resolved.file).toString(), { headers: request.headers });
  const headers = new Headers(upstream.headers);
  headers.set('access-control-allow-origin', '*'); // halaman aplikasi berorigin file://; aset bukan rahasia antar-halaman
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers });
}
