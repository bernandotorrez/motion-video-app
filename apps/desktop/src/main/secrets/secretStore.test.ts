import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSecretStore, type SafeStorageLike } from './secretStore';

/** Cipher tiruan yang reversibel tetapi tidak menyisakan plaintext (XOR + awalan). */
const xor = (b: Buffer) => Buffer.from(b.map((x) => x ^ 0x5a));
const fakeSafeStorage = (over: Partial<SafeStorageLike> = {}): SafeStorageLike => ({
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.concat([Buffer.from('v10'), xor(Buffer.from(s, 'utf8'))]),
  decryptString: (b) => {
    if (b.subarray(0, 3).toString() !== 'v10') throw new Error('bukan data terenkripsi');
    return xor(b.subarray(3)).toString('utf8');
  },
  ...over,
});

const KEY = 'sk-ant-api03-RAHASIA-1234567890';
let dir: string;
let file: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gerak-secrets-'));
  file = join(dir, 'secrets.bin');
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const make = (over: Partial<SafeStorageLike> = {}, platform: NodeJS.Platform = 'darwin', log = { warn: vi.fn() }) =>
  createSecretStore({ filePath: file, safeStorage: fakeSafeStorage(over), platform, log, now: () => new Date('2026-11-22T10:00:00.000Z') });

describe('SecretStore', () => {
  it('menyimpan dan membaca kembali; has/delete bekerja', async () => {
    const s = make();
    expect(await s.has('anthropic')).toBe(false);
    await s.set('anthropic', KEY);
    expect(await s.has('anthropic')).toBe(true);
    expect(await s.get('anthropic')).toBe(KEY);
    await s.delete('anthropic');
    expect(await s.has('anthropic')).toBe(false);
    expect(await s.get('anthropic')).toBeUndefined();
  });

  it('berkas secrets.bin tidak memuat plaintext (key maupun nama penyedia)', async () => {
    const s = make();
    await s.set('anthropic', KEY);
    await s.set('profile:openrouter', 'sk-or-v1-LAINNYA-0987654321');
    const raw = (await readFile(file)).toString('latin1');
    for (const needle of [KEY, 'sk-ant', 'RAHASIA', 'sk-or', 'LAINNYA', 'anthropic', 'openrouter']) expect(raw).not.toContain(needle);
  });

  it('key per profil terpisah dari penyedia bawaan, dan bertahan setelah instance baru', async () => {
    await make().set('profile:openrouter', 'key-profil-1');
    await make().set('google', 'key-google-1');
    const s = make();
    expect(await s.get('profile:openrouter')).toBe('key-profil-1');
    expect(await s.get('google')).toBe('key-google-1');
    expect(await s.get('anthropic')).toBeUndefined();
  });

  it('banyak set bersamaan diserialkan: tidak ada key yang hilang', async () => {
    const s = make();
    await Promise.all(['anthropic', 'google', 'elevenlabs', 'profile:a', 'profile:b'].map((r, i) => s.set(r as 'anthropic', `kunci-nomor-${i}`)));
    for (const [i, r] of ['anthropic', 'google', 'elevenlabs', 'profile:a', 'profile:b'].entries()) {
      expect(await s.get(r as 'anthropic')).toBe(`kunci-nomor-${i}`);
    }
  });

  it('menghapus key yang tidak ada tidak membuat/mengubah berkas', async () => {
    const s = make();
    await s.delete('anthropic');
    expect(await readdir(dir)).toEqual([]);
  });

  it('tidak meninggalkan berkas sementara dan memakai izin 0600', async () => {
    await make().set('anthropic', KEY);
    expect(await readdir(dir)).toEqual(['secrets.bin']);
    if (process.platform !== 'win32') {
      const { mode } = await (await import('node:fs/promises')).stat(file);
      expect(mode & 0o777).toBe(0o600);
    }
  });

  it('enkripsi tidak tersedia → SECRET_STORE_UNAVAILABLE dan tidak menulis apa pun', async () => {
    const s = make({ isEncryptionAvailable: () => false });
    expect(s.backend()).toBe('unavailable');
    await expect(s.set('anthropic', KEY)).rejects.toMatchObject({ code: 'SECRET_STORE_UNAVAILABLE' });
    expect(await readdir(dir)).toEqual([]);
  });

  describe('Linux tanpa keyring', () => {
    const basic = { getSelectedStorageBackend: () => 'basic_text' };
    it('backend dilaporkan basic-text dan simpan ditolak sampai pengguna menyetujui', async () => {
      const s = make(basic, 'linux');
      expect(s.backend()).toBe('basic-text');
      await expect(s.set('anthropic', KEY)).rejects.toMatchObject({ code: 'SECRET_STORE_INSECURE' });
      expect(await readdir(dir)).toEqual([]);
      await s.set('anthropic', KEY, { acceptInsecure: true });
      expect(await s.get('anthropic')).toBe(KEY);
    });

    it('keyring sungguhan (gnome_libsecret/kwallet) dianggap aman; backend Linux hanya dicek di Linux', async () => {
      expect(make({ getSelectedStorageBackend: () => 'gnome_libsecret' }, 'linux').backend()).toBe('os-keychain');
      expect(make({ getSelectedStorageBackend: () => 'kwallet6' }, 'linux').backend()).toBe('os-keychain');
      expect(make({ getSelectedStorageBackend: () => 'unknown' }, 'linux').backend()).toBe('basic-text');
      expect(make(basic, 'darwin').backend()).toBe('os-keychain');
      expect(make(basic, 'win32').backend()).toBe('os-keychain');
    });
  });

  it('berkas tidak bisa didekripsi: dicadangkan, dianggap kosong, peringatan dicatat tanpa isi key', async () => {
    await writeFile(file, Buffer.from('sampah acak bukan terenkripsi'));
    const log = { warn: vi.fn() };
    const s = make({}, 'darwin', log);
    expect(await s.has('anthropic')).toBe(false);
    const backup = (await readdir(dir)).find((f) => f.startsWith('secrets.rusak-'));
    expect(backup).toBe('secrets.rusak-2026-11-22T10-00-00-000Z.bin');
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain('sampah');
    await s.set('anthropic', KEY);
    expect(await s.get('anthropic')).toBe(KEY);
  });

  it('isi terdekripsi bukan objek → diperlakukan rusak', async () => {
    const ss = fakeSafeStorage();
    await writeFile(file, ss.encryptString('[1,2,3]'));
    expect(await make().has('anthropic')).toBe(false);
  });
});
