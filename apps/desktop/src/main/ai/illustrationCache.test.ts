import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IllustrationRecord } from '@gerak/ai';
import { afterEach, describe, expect, it } from 'vitest';
import { createDiskIllustrationCache } from './illustrationCache';

const record: IllustrationRecord = { svg: '<svg viewBox="0 0 1 1"/>', viewBox: [0, 0, 1, 1], parts: [{ id: 'part-a', pivot: [0.5, 0.5], description: 'a' }], model: 'm' };
const KEY = 'abcdef0123456789abcdef01';
const dirs: string[] = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'gerak-illu-'));
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

describe('createDiskIllustrationCache', () => {
  it('menyimpan dan membaca ulang (juga lewat instance baru = antar sesi); folder dibuat otomatis', async () => {
    const dir = join(tmp(), 'dalam', 'illustrations');
    await createDiskIllustrationCache(dir).set(KEY, record);
    expect(await createDiskIllustrationCache(dir).get(KEY)).toEqual(record);
    expect(readdirSync(dir)).toEqual([`${KEY}.json`]);
  });

  it('tidak ada → undefined', async () => {
    expect(await createDiskIllustrationCache(tmp()).get(KEY)).toBeUndefined();
  });

  it('berkas rusak atau bentuk salah dianggap tidak ada (tanpa melempar)', async () => {
    const dir = tmp();
    const warns: unknown[][] = [];
    const cache = createDiskIllustrationCache(dir, { warn: (...a) => warns.push(a) });
    writeFileSync(join(dir, `${KEY}.json`), '{bukan json');
    expect(await cache.get(KEY)).toBeUndefined();
    writeFileSync(join(dir, `${KEY}.json`), JSON.stringify({ svg: 1 }));
    expect(await cache.get(KEY)).toBeUndefined();
    expect(warns.length).toBeGreaterThan(0);
  });

  it('kunci yang bukan hex 24 karakter ditolak (tidak bisa keluar dari folder)', async () => {
    const cache = createDiskIllustrationCache(tmp());
    await expect(cache.get('../../etc/passwd')).resolves.toBeUndefined();
    await expect(cache.set('../x', record)).resolves.toBeUndefined();
  });

  it('gagal menulis (folder tak bisa dibuat) tidak melempar', async () => {
    const dir = tmp();
    writeFileSync(join(dir, 'berkas'), 'x'); // "folder" tujuan adalah berkas biasa
    const warns: unknown[][] = [];
    await expect(createDiskIllustrationCache(join(dir, 'berkas', 'sub'), { warn: (...a) => warns.push(a) }).set(KEY, record)).resolves.toBeUndefined();
    expect(warns.length).toBe(1);
  });
});
