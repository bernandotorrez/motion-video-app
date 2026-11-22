import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { IllustrationCache, IllustrationRecord } from '@gerak/ai';

const KEY = /^[0-9a-f]{24}$/;

const isRecord = (v: unknown): v is IllustrationRecord => {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r['svg'] === 'string' &&
    typeof r['model'] === 'string' &&
    Array.isArray(r['viewBox']) && r['viewBox'].length === 4 && r['viewBox'].every((n) => typeof n === 'number' && Number.isFinite(n)) &&
    Array.isArray(r['parts']) && r['parts'].every((p) => typeof p === 'object' && p !== null && typeof (p as { id?: unknown }).id === 'string')
  );
};

/**
 * Cache ilustrasi AI di disk (`userData/illustrations/<kunci>.json`): prop yang sama tidak digambar ulang antar
 * proyek maupun antar sesi (docs/04 Stage 3a). Berkas rusak dianggap tidak ada (digambar ulang, bukan crash); kunci
 * yang bukan hex 24 karakter ditolak agar tidak bisa dipakai keluar dari folder.
 */
export function createDiskIllustrationCache(dir: string, log?: { warn(...a: unknown[]): void }): IllustrationCache {
  const file = (key: string) => {
    if (!KEY.test(key)) throw new Error('kunci cache tidak valid');
    return join(dir, `${key}.json`);
  };
  return {
    async get(key) {
      try {
        const parsed: unknown = JSON.parse(await readFile(file(key), 'utf8'));
        if (isRecord(parsed)) return parsed;
        log?.warn('[ai] cache ilustrasi rusak, diabaikan');
      } catch (e) {
        if ((e as { code?: string }).code !== 'ENOENT') log?.warn('[ai] cache ilustrasi tak terbaca, diabaikan');
      }
      return undefined;
    },
    async set(key, value) {
      if (!KEY.test(key)) {
        log?.warn('[ai] kunci cache ilustrasi tidak valid, tidak disimpan');
        return;
      }
      const target = file(key);
      const tmp = `${target}.tmp`;
      try {
        await mkdir(dir, { recursive: true });
        await writeFile(tmp, JSON.stringify(value));
        await rename(tmp, target);
      } catch (e) {
        await unlink(tmp).catch(() => undefined);
        // Cache hanyalah akselerator: gagal menulis tidak boleh menggagalkan generasi.
        log?.warn('[ai] gagal menulis cache ilustrasi', e instanceof Error ? e.name : 'error');
      }
    },
  };
}
