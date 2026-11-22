import { existsSync, renameSync, rmSync } from 'node:fs';
import { dirname, basename, extname, join } from 'node:path';

/**
 * Rotasi log: main.log → main.1.log → … → main.{keep}.log; yang tertua dibuang.
 * Dipanggil electron-log saat berkas melewati `maxSize` (5 berkas × 5 MB).
 */
export function rotateLogFiles(file: string, keep = 5): void {
  const dir = dirname(file);
  const ext = extname(file);
  const stem = basename(file, ext);
  const numbered = (n: number) => join(dir, `${stem}.${n}${ext}`);

  rmSync(numbered(keep), { force: true });
  for (let n = keep - 1; n >= 1; n--) {
    if (existsSync(numbered(n))) renameSync(numbered(n), numbered(n + 1));
  }
  if (existsSync(file)) renameSync(file, numbered(1));
}
