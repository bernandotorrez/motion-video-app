import { dirname, join } from 'node:path';
import type { NavigationContext } from './policy';

/** Konteks "mana yang dianggap halaman aplikasi sendiri" (dipakai guard navigasi & validasi sender IPC). */
export function navigationContext(): NavigationContext {
  const raw = process.env['ELECTRON_RENDERER_URL'];
  return {
    devOrigin: raw ? new URL(raw).origin : undefined,
    // main berada di `out/main`; halaman renderer di `out/renderer`.
    appFileRoot: join(dirname(__dirname), 'renderer'),
  };
}
