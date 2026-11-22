import { app, safeStorage } from 'electron';
import { join } from 'node:path';
import { AppError } from '@gerak/ipc-contract';
import { handle } from '../ipc/router';
import { logger } from '../logging/logger';
import { createSecretStore, type SafeStorageLike, type SecretStore } from './secretStore';
import { findSecretTester } from './secretTesters';

let store: SecretStore | undefined;

/** Penyimpanan rahasia tunggal untuk modul main (adapter AI/TTS). Jangan pernah dikembalikan lewat IPC. */
export function secrets(): SecretStore {
  if (!store) throw new Error('initSecrets() belum dipanggil');
  return store;
}

/** Cipher uji (BUKAN enkripsi nyata): hanya di build non-produksi agar E2E tidak memicu dialog Keychain OS. */
function e2eFakeSafeStorage(): SafeStorageLike {
  const xor = (b: Buffer) => Buffer.from(b.map((x) => x ^ 0x5a));
  return {
    isEncryptionAvailable: () => true,
    encryptString: (s) => xor(Buffer.from(s, 'utf8')),
    decryptString: (b) => xor(b).toString('utf8'),
  };
}

export function initSecrets(): SecretStore {
  const useFake = !app.isPackaged && process.env['GERAK_E2E_FAKE_SECRETS'] === '1';
  store = createSecretStore({
    filePath: join(app.getPath('userData'), 'secrets.bin'),
    safeStorage: useFake ? e2eFakeSafeStorage() : safeStorage,
    log: logger,
  });
  return store;
}

export function registerSecretsHandlers(): void {
  handle('secrets:status', () => ({ backend: secrets().backend() }));
  handle('secrets:set', async ({ ref, key, acceptInsecure }) => {
    await secrets().set(ref, key, acceptInsecure === undefined ? {} : { acceptInsecure });
    return { ok: true as const };
  });
  handle('secrets:has', ({ ref }) => secrets().has(ref));
  handle('secrets:delete', ({ ref }) => secrets().delete(ref));
  handle('secrets:test', async ({ ref }) => {
    const key = await secrets().get(ref);
    if (key === undefined) throw new AppError('AUTH_INVALID', 'error.secrets.missing');
    const tester = findSecretTester(ref);
    if (!tester) return { ok: false, reason: 'error.secrets.noTester' };
    try {
      return await tester(key, ref);
    } catch (e) {
      // Pesan error penyedia bisa memuat potongan key; jangan diteruskan ke renderer.
      logger.warn('[secrets] uji key gagal', e instanceof Error ? e.name : 'error');
      return { ok: false, reason: 'error.secrets.testFailed' };
    }
  });
}
