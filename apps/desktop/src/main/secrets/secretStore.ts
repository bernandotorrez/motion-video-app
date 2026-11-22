import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { AppError, type SecretRefData, type SecretsBackendData } from '@gerak/ipc-contract';

/** Bagian `electron.safeStorage` yang dipakai; disuntik agar tes tidak menyentuh Keychain/DPAPI. */
export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(plain: string): Buffer;
  decryptString(encrypted: Buffer): string;
  /** Hanya ada di Linux: 'basic_text' = tanpa keyring (enkripsi lemah). */
  getSelectedStorageBackend?(): string;
}

export interface SecretStoreOptions {
  /** Berkas `secrets.bin` di userData. */
  filePath: string;
  safeStorage: SafeStorageLike;
  platform?: NodeJS.Platform;
  log?: { warn(...a: unknown[]): void };
  now?: () => Date;
}

export interface SecretStore {
  backend(): SecretsBackendData;
  /** Hanya untuk modul main (adapter AI/TTS). TIDAK boleh diekspos lewat channel IPC. */
  get(ref: SecretRefData): Promise<string | undefined>;
  has(ref: SecretRefData): Promise<boolean>;
  set(ref: SecretRefData, key: string, opts?: { acceptInsecure?: boolean }): Promise<void>;
  delete(ref: SecretRefData): Promise<void>;
}

type Vault = Record<string, string>;
const isMissing = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: string }).code === 'ENOENT';

export function createSecretStore(options: SecretStoreOptions): SecretStore {
  const { filePath, safeStorage } = options;
  const platform = options.platform ?? process.platform;
  const now = options.now ?? (() => new Date());
  /** Baca-ubah-tulis diserialkan agar dua `set` bersamaan tidak saling menghapus. */
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const result = queue.then(fn, fn);
    queue = result.catch(() => undefined);
    return result;
  };

  const backend = (): SecretsBackendData => {
    if (!safeStorage.isEncryptionAvailable()) return 'unavailable';
    // Linux tanpa gnome-libsecret/kwallet: Chromium jatuh ke 'basic_text' (kunci hard-coded) atau 'unknown'.
    if (platform === 'linux') {
      const selected = safeStorage.getSelectedStorageBackend?.();
      if (selected === 'basic_text' || selected === 'unknown') return 'basic-text';
    }
    return 'os-keychain';
  };

  async function read(): Promise<Vault> {
    let blob: Buffer;
    try {
      blob = await readFile(filePath);
    } catch (e) {
      if (isMissing(e)) return {};
      throw e;
    }
    try {
      const parsed: unknown = JSON.parse(safeStorage.decryptString(blob));
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('bentuk salah');
      return Object.fromEntries(Object.entries(parsed).filter((e): e is [string, string] => typeof e[1] === 'string'));
    } catch (e) {
      // Biasanya kunci OS berubah (profil pengguna dipindah). Berkas dicadangkan, bukan ditimpa diam-diam.
      const backup = join(dirname(filePath), `secrets.rusak-${now().toISOString().replace(/[:.]/g, '-')}.bin`);
      await rename(filePath, backup).catch(() => undefined);
      options.log?.warn('[secrets] secrets.bin tidak dapat didekripsi; dicadangkan dan dikosongkan', e instanceof Error ? e.name : 'error');
      return {};
    }
  }

  async function write(vault: Vault): Promise<void> {
    await mkdir(dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${process.pid}.tmp`;
    await writeFile(tmp, safeStorage.encryptString(JSON.stringify(vault)), { mode: 0o600 });
    await rename(tmp, filePath);
  }

  function assertUsable(acceptInsecure: boolean | undefined): void {
    const b = backend();
    if (b === 'unavailable') throw new AppError('SECRET_STORE_UNAVAILABLE', 'error.secrets.unavailable');
    if (b === 'basic-text' && !acceptInsecure) throw new AppError('SECRET_STORE_INSECURE', 'error.secrets.insecure');
  }

  return {
    backend,
    get: (ref) => serial(async () => (await read())[ref]),
    has: (ref) => serial(async () => (await read())[ref] !== undefined),
    set: (ref, key, opts) =>
      serial(async () => {
        assertUsable(opts?.acceptInsecure);
        const vault = await read();
        vault[ref] = key;
        await write(vault);
      }),
    delete: (ref) =>
      serial(async () => {
        const vault = await read();
        if (!(ref in vault)) return;
        delete vault[ref];
        await write(vault);
      }),
  };
}
