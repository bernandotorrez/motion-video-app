import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  AppError,
  migrateSettings,
  mergeSettings,
  Settings,
  type SettingsData,
  type SettingsPatchData,
} from '@gerak/ipc-contract';

export interface SettingsServiceOptions {
  /** Berkas `settings.json` di userData. */
  filePath: string;
  /** Nilai default yang bergantung OS (folder proyek/keluaran); sisanya dari default skema. */
  pathDefaults: { projectsDir: string; outputDir: string };
  /** Dipanggil setiap settings berubah (untuk siaran `settings:changed`). */
  onChange?: (settings: SettingsData) => void;
  log?: { info(...a: unknown[]): void; warn(...a: unknown[]): void };
  now?: () => Date;
}

export interface SettingsService {
  /** Membaca berkas (atau membuat default). Harus dipanggil sekali sebelum `get`/`set`. */
  load(): Promise<SettingsData>;
  get(): SettingsData;
  set(patch: SettingsPatchData): Promise<SettingsData>;
  /** true sekali bila berkas rusak/terlalu baru dan direset pada `load`; lalu dikosongkan. */
  takeResetNotice(): boolean;
}

const isMissing = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: string }).code === 'ENOENT';
const stamp = (d: Date) => d.toISOString().replace(/[:.]/g, '-');

/** Tulis atomik: tulis ke berkas sementara di folder yang sama lalu rename, supaya crash tidak meninggalkan JSON setengah jadi. */
async function writeAtomic(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, text, 'utf8');
  await rename(tmp, path);
}

export function createSettingsService(options: SettingsServiceOptions): SettingsService {
  const { filePath, pathDefaults } = options;
  const log = options.log;
  const now = options.now ?? (() => new Date());
  let current: SettingsData | undefined;
  let resetNotice = false;
  /** Penulisan diserialkan agar dua `set` beruntun tidak saling menimpa. */
  let queue: Promise<unknown> = Promise.resolve();

  const defaults = (): SettingsData => {
    const base = Settings.parse({});
    return { ...base, projectsDir: pathDefaults.projectsDir, render: { ...base.render, outputDir: pathDefaults.outputDir } };
  };

  /** Isi bidang bergantung-OS yang kosong (berkas dari versi lama / dikosongkan pengguna). */
  const withPathDefaults = (s: SettingsData): SettingsData => ({
    ...s,
    projectsDir: s.projectsDir || pathDefaults.projectsDir,
    render: { ...s.render, outputDir: s.render.outputDir || pathDefaults.outputDir },
  });

  const persist = (s: SettingsData) => writeAtomic(filePath, `${JSON.stringify(s, null, 2)}\n`);

  async function resetWithBackup(reason: string): Promise<SettingsData> {
    const backup = join(dirname(filePath), `settings.rusak-${stamp(now())}.json`);
    try {
      await rename(filePath, backup);
      log?.warn(`[settings] berkas dipindah ke ${backup}: ${reason}`);
    } catch (e) {
      log?.warn('[settings] gagal mencadangkan berkas rusak', e);
    }
    const fresh = defaults();
    await persist(fresh);
    resetNotice = true;
    return fresh;
  }

  const getCurrent = (): SettingsData => {
    if (!current) throw new Error('SettingsService.load() belum dipanggil');
    return current;
  };

  return {
    async load() {
      let text: string;
      try {
        text = await readFile(filePath, 'utf8');
      } catch (e) {
        if (!isMissing(e)) throw e;
        current = defaults();
        await persist(current);
        return current;
      }

      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        current = await resetWithBackup('JSON tidak valid');
        return current;
      }
      const migrated = migrateSettings(raw);
      if (!migrated.ok) {
        current = await resetWithBackup(`migrasi gagal (${migrated.reason})`);
        return current;
      }
      const parsed = Settings.safeParse(migrated.value);
      if (!parsed.success) {
        current = await resetWithBackup(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
        return current;
      }
      current = withPathDefaults(parsed.data);
      // Simpan ulang bila migrasi/default mengubah isi, agar berkas selalu bentuk terbaru.
      if (JSON.stringify(current) !== JSON.stringify(raw)) await persist(current);
      return current;
    },

    get: getCurrent,

    set(patch) {
      const run = async (): Promise<SettingsData> => {
        const base = getCurrent();
        const merged = Settings.safeParse(mergeSettings(base, patch));
        if (!merged.success) {
          throw new AppError('VALIDATION', 'error.ipc.validation', false, merged.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
        }
        const next = withPathDefaults(merged.data);
        if (JSON.stringify(next) === JSON.stringify(base)) return base;
        await persist(next);
        current = next;
        options.onChange?.(next);
        return next;
      };
      const result = queue.then(run, run);
      queue = result.catch(() => undefined);
      return result;
    },

    takeResetNotice() {
      const was = resetNotice;
      resetNotice = false;
      return was;
    },
  };
}
