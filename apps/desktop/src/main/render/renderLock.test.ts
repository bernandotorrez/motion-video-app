import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { acquireRenderLock } from './renderLock';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gerak-lock-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));
const exists = (p: string) => readFile(p).then(() => true, () => false);

describe('acquireRenderLock (satu ekspor per proyek lintas proses)', () => {
  it('kedua kalinya ditolak selama pemegang hidup; setelah release bisa diambil lagi', async () => {
    const first = await acquireRenderLock(dir, 'j1', { alive: () => true, pid: 111 });
    expect(first).toBeDefined();
    expect(await acquireRenderLock(dir, 'j2', { alive: () => true, pid: 222 })).toBeUndefined();
    await first!.release();
    expect(await exists(join(dir, '.render.lock'))).toBe(false);
    expect(await acquireRenderLock(dir, 'j3', { alive: () => true, pid: 222 })).toBeDefined();
  });

  it('kunci basi (pemegang sudah mati) diambil alih', async () => {
    await writeFile(join(dir, '.render.lock'), JSON.stringify({ pid: 999999, jobId: 'lama' }));
    const lock = await acquireRenderLock(dir, 'baru', { alive: () => false });
    expect(lock).toBeDefined();
    expect(JSON.parse(await readFile(join(dir, '.render.lock'), 'utf8')).jobId).toBe('baru');
  });

  it('kunci berpid proses ini tetapi bukan milik job kita dianggap basi (pid terpakai ulang / proses lama jatuh) agar ekspor tidak terblokir selamanya', async () => {
    await writeFile(join(dir, '.render.lock'), JSON.stringify({ pid: process.pid, jobId: 'yatim' }));
    expect(await acquireRenderLock(dir, 'baru')).toBeDefined();
    expect(JSON.parse(await readFile(join(dir, '.render.lock'), 'utf8')).jobId).toBe('baru');
  });

  it('berkas kunci rusak dianggap basi', async () => {
    await writeFile(join(dir, '.render.lock'), '{bukan json');
    expect(await acquireRenderLock(dir, 'j1', { alive: () => true })).toBeDefined();
  });

  it('release tidak menghapus kunci milik job lain', async () => {
    const mine = await acquireRenderLock(dir, 'j1', { alive: () => false });
    await writeFile(join(dir, '.render.lock'), JSON.stringify({ pid: process.ppid, jobId: 'lain' }));
    await mine!.release();
    expect(await exists(join(dir, '.render.lock'))).toBe(true);
  });
});
