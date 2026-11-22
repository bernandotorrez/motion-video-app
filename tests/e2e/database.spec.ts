import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp } from './helpers/launch';

/** Header SQLite: "SQLite format 3\0"; `user_version` = 4 byte big-endian di offset 60. */
function readUserVersion(path: string): { magic: string; userVersion: number } {
  const fd = openSync(path, 'r');
  try {
    const buf = Buffer.alloc(100);
    readSync(fd, buf, 0, 100, 0);
    return { magic: buf.subarray(0, 15).toString('ascii'), userVersion: buf.readUInt32BE(60) };
  } finally {
    closeSync(fd);
  }
}

const logText = (userData: string) => {
  const dir = join(userData, 'logs');
  return readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
};

test('build produksi membuka gerak.db (better-sqlite3 termuat), migrasi berjalan sekali', async () => {
  const first = await launchApp();
  const db = join(first.userData, 'gerak.db');
  await expect.poll(() => existsSync(db)).toBe(true);
  await first.app.close();

  const header = readUserVersion(db);
  expect(header.magic).toBe('SQLite format 3');
  expect(header.userVersion).toBeGreaterThanOrEqual(1);
  expect(logText(first.userData)).toMatch(/\[db\] siap.*migrasiBaru: [1-9]/s);

  // Buka lagi dengan userData yang sama: tidak ada migrasi baru dan versi tidak berubah.
  const second = await launchApp({ userDataDir: first.userData });
  await second.app.close();
  expect(readUserVersion(db).userVersion).toBe(header.userVersion);
  expect(logText(first.userData)).toMatch(/migrasiBaru: 0/);
});
