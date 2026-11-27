import { readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { protocol, type Session } from 'electron';
import { logger } from '../logging/logger';
import { resolveSandboxFile, SANDBOX_SCHEME, sandboxHeaders } from './sandboxPath';

/** Hasil `vite build -c vite.sandbox.config.ts` (out/sandbox), di sebelah out/main baik saat dev maupun terpaket. */
const sandboxRoot = () => join(__dirname, '..', 'sandbox');

/**
 * Hak istimewa scheme (didaftarkan bersama scheme aset, sebelum `ready`). `corsEnabled` WAJIB: dokumen runner berorigin
 * opaque memuat skrip modulnya lintas-origin (CORS); tanpa ini Chromium menolak skripnya (terbukti di E2E).
 */
export const SANDBOX_PRIVILEGES = { scheme: SANDBOX_SCHEME, privileges: { standard: true, secure: true, corsEnabled: true } } as const;

async function handler(request: Request): Promise<Response> {
  const root = sandboxRoot();
  const file = resolveSandboxFile(request.url, root);
  if (!file) return new Response('Not found', { status: 404 });
  try {
    return new Response(await readFile(file), { status: 200, headers: sandboxHeaders(relative(root, file).split('\\').join('/')) });
  } catch (e) {
    logger.warn('[sandbox] runner tidak ditemukan; jalankan build:sandbox', String(e));
    return new Response('Not found', { status: 404 });
  }
}

export function installSandboxProtocol(): void {
  protocol.handle(SANDBOX_SCHEME, handler);
}

/** Session partisi lain (jendela render) tidak mewarisi handler. */
export function installSandboxProtocolOn(ses: Session): void {
  ses.protocol.handle(SANDBOX_SCHEME, handler);
}
