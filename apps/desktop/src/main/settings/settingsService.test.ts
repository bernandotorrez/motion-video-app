import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Settings, SETTINGS_VERSION, type SettingsData } from '@gerak/ipc-contract';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSettingsService } from './settingsService';

let dir: string;
let file: string;
const PATHS = { projectsDir: '/docs/Proyek', outputDir: '/docs/Hasil' };
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gerak-settings-'));
  file = join(dir, 'settings.json');
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const make = (extra: Partial<Parameters<typeof createSettingsService>[0]> = {}) =>
  createSettingsService({ filePath: file, pathDefaults: PATHS, now: () => new Date('2026-11-22T10:00:00.000Z'), ...extra });
const readJson = async () => JSON.parse(await readFile(file, 'utf8')) as SettingsData;

const PROFILE = {
  id: 'openrouter', name: 'OpenRouter saya', protocol: 'openai-chat' as const, baseUrl: 'https://openrouter.ai/api/v1',
  models: { plan: 'a/b', scene: 'a/b', edit: 'a/b', light: 'a/c' },
};

describe('load', () => {
  it('tanpa berkas: membuat default (bahasa Indonesia, tema sistem, telemetri mati) dan menulisnya', async () => {
    const s = make();
    const loaded = await s.load();
    expect(loaded).toMatchObject({ version: SETTINGS_VERSION, locale: 'id', projectsDir: PATHS.projectsDir, telemetry: { enabled: false } });
    expect(loaded.render.outputDir).toBe(PATHS.outputDir);
    expect(loaded.appearance).toEqual({ theme: 'system', reducedMotion: 'system', uiScale: 1 });
    expect(await readJson()).toEqual(loaded);
    expect(s.takeResetNotice()).toBe(false);
  });

  it('berkas valid dimuat apa adanya; kunci yang hilang diberi default dan berkas dinormalkan', async () => {
    await writeFile(file, JSON.stringify({ version: 1, locale: 'en', appearance: { theme: 'dark' } }));
    const loaded = await make().load();
    expect(loaded).toMatchObject({ locale: 'en', appearance: { theme: 'dark', uiScale: 1 }, ai: { provider: 'anthropic', maxParallel: 3 } });
    expect(await readJson()).toEqual(loaded);
  });

  it('berkas lama tanpa version dimigrasi ke versi terbaru', async () => {
    await writeFile(file, JSON.stringify({ locale: 'en' }));
    expect((await make().load()).version).toBe(SETTINGS_VERSION);
  });

  it.each([
    ['JSON tidak valid', '{ ini bukan json'],
    ['bukan objek', '[1,2,3]'],
    ['nilai di luar rentang', JSON.stringify({ version: 1, appearance: { uiScale: 9 } })],
    ['kunci tak dikenal', JSON.stringify({ version: 1, rahasia: true })],
    ['versi lebih baru dari aplikasi', JSON.stringify({ version: 99 })],
    ['telemetri diaktifkan', JSON.stringify({ version: 1, telemetry: { enabled: true } })],
  ])('berkas rusak (%s): dicadangkan, default dipakai, dan pemberitahuan reset muncul sekali', async (_name, content) => {
    await writeFile(file, content);
    const warn = vi.fn();
    const s = make({ log: { info: vi.fn(), warn } });
    const loaded = await s.load();
    expect(loaded).toEqual(await readJson());
    expect(loaded.locale).toBe('id');
    const files = await readdir(dir);
    const backup = files.find((f) => f.startsWith('settings.rusak-'));
    expect(backup).toBe('settings.rusak-2026-11-22T10-00-00-000Z.json');
    expect(await readFile(join(dir, backup!), 'utf8')).toBe(content); // isi asli utuh agar bisa dipulihkan manual
    expect(warn).toHaveBeenCalled();
    expect(s.takeResetNotice()).toBe(true);
    expect(s.takeResetNotice()).toBe(false);
  });

  it('get/set sebelum load → error yang jelas', async () => {
    const s = make();
    expect(() => s.get()).toThrow(/load\(\)/);
    await expect(s.set({ locale: 'en' })).rejects.toThrow(/load\(\)/);
  });
});

describe('set', () => {
  it('menggabung per-kunci (bagian lain tetap), menyimpan ke disk, dan memberi tahu pendengar', async () => {
    const onChange = vi.fn();
    const s = make({ onChange });
    await s.load();
    const next = await s.set({ appearance: { theme: 'dark' } });
    expect(next.appearance).toEqual({ theme: 'dark', reducedMotion: 'system', uiScale: 1 });
    expect(next.locale).toBe('id');
    expect(await readJson()).toEqual(next);
    expect(s.get()).toBe(next);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(next);
  });

  it('tidak menulis ulang dan tidak menyiarkan bila tidak ada yang berubah', async () => {
    const onChange = vi.fn();
    const s = make({ onChange });
    const before = await s.load();
    expect(await s.set({ locale: 'id' })).toBe(before);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('nilai tidak valid ditolak sebagai VALIDATION dan tidak mengubah apa pun', async () => {
    const s = make();
    const before = await s.load();
    await expect(s.set({ ai: { provider: 'custom' } })).rejects.toMatchObject({ code: 'VALIDATION' }); // tanpa profil aktif
    await expect(s.set({ ai: { activeProfileId: 'tidak-ada' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(s.get()).toBe(before);
    expect(await readJson()).toEqual(before);
  });

  it('array profil diganti utuh; penyedia kustom valid setelah profilnya ada', async () => {
    const s = make();
    await s.load();
    const next = await s.set({ ai: { provider: 'custom', activeProfileId: 'openrouter', profiles: [PROFILE] } });
    expect(next.ai.profiles).toEqual([PROFILE]);
    const replaced = await s.set({ ai: { provider: 'anthropic', profiles: [] } }).catch((e: unknown) => e);
    // activeProfileId lama masih menunjuk profil yang dihapus → harus ditolak, bukan dibiarkan menggantung
    expect(replaced).toMatchObject({ code: 'VALIDATION' });
    expect(s.get().ai.profiles).toHaveLength(1);
  });

  it('banyak set bersamaan diserialkan: tidak ada yang hilang', async () => {
    const s = make();
    await s.load();
    await Promise.all([
      s.set({ appearance: { theme: 'light' } }),
      s.set({ tts: { speed: 1.2 } }),
      s.set({ render: { workers: 4 } }),
      s.set({ locale: 'en' }),
    ]);
    expect(await readJson()).toMatchObject({ locale: 'en', appearance: { theme: 'light' }, tts: { speed: 1.2 }, render: { workers: 4 } });
  });

  it('set yang gagal tidak merusak antrean berikutnya', async () => {
    const s = make();
    await s.load();
    await expect(s.set({ appearance: { uiScale: 5 } })).rejects.toBeDefined();
    await expect(s.set({ locale: 'en' })).resolves.toMatchObject({ locale: 'en' });
  });

  it('folder yang dikosongkan pengguna kembali ke default OS', async () => {
    const s = make();
    await s.load();
    const next = await s.set({ projectsDir: '', render: { outputDir: '' } });
    expect(next.projectsDir).toBe(PATHS.projectsDir);
    expect(next.render.outputDir).toBe(PATHS.outputDir);
  });

  it('tidak meninggalkan berkas sementara', async () => {
    const s = make();
    await s.load();
    await s.set({ locale: 'en' });
    expect((await readdir(dir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });
});

describe('berkas hasil', () => {
  it('selalu lolos skema penuh', async () => {
    const s = make();
    await s.load();
    await s.set({ ai: { models: { plan: 'model-x' } } });
    expect(Settings.safeParse(await readJson()).success).toBe(true);
  });
});
