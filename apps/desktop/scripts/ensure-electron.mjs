// pnpm bisa melewati skrip pasca-pasang Electron (binary tidak terunduh). Skrip ini memastikan
// binary ada; bila belum, menjalankan installer resmi Electron. Aman dijalankan berulang kali.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const electronDir = dirname(require.resolve('electron/package.json'));

if (existsSync(join(electronDir, 'path.txt')) && existsSync(join(electronDir, 'dist'))) {
  process.exit(0);
}

console.log('[ensure-electron] Binary Electron belum ada, mengunduh…');
const result = spawnSync(process.execPath, [join(electronDir, 'install.js')], { stdio: 'inherit' });
process.exit(result.status ?? 1);
