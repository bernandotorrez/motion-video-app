/**
 * Content-Security-Policy untuk renderer (docs/02 §8). Renderer tidak boleh memanggil API eksternal:
 * semua HTTP ke AI/TTS berjalan di main process.
 */
export function buildCsp(options: { dev: boolean }): string {
  const scriptSrc = options.dev ? "'self' 'unsafe-inline'" : "'self'";
  const connectSrc = options.dev
    ? "'self' gerak-asset: ws://localhost:* http://localhost:*"
    : "'self' gerak-asset:";
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: gerak-asset:",
    "media-src 'self' blob: gerak-asset:",
    "font-src 'self' gerak-asset:",
    `connect-src ${connectSrc}`,
    // Runner elemen code (iframe sandbox, origin opaque); eval hanya diizinkan di sana, tidak di halaman ini.
    'frame-src gerak-sandbox:',
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}
