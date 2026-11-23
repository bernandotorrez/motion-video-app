import { AppError, type SecretRefData } from '@gerak/ipc-contract';
import { invoke } from '../lib/api';

/** `AppError.userMessage` atau alasan uji adalah kunci i18n; selain itu jatuh ke galat umum. */
const isKey = (v: string | undefined): v is string => typeof v === 'string' && /^[a-z]+(\.[A-Za-z]+)+$/.test(v);

export type ConnectResult = { ok: true } | { ok: false; messageKey: string };

/**
 * Menyimpan lalu menguji key penyedia apa pun (`anthropic`, `google`, `elevenlabs`, atau `profile:<id>`).
 * Key yang ditolak/gagal diuji DIHAPUS agar tidak tertinggal; galat dikembalikan sebagai kunci i18n.
 */
export async function connectSecret(ref: SecretRefData, key: string, acceptInsecure: boolean): Promise<ConnectResult> {
  try {
    await invoke('secrets:set', { ref, key, ...(acceptInsecure ? { acceptInsecure: true } : {}) });
  } catch (e) {
    return { ok: false, messageKey: e instanceof AppError && isKey(e.userMessage) ? e.userMessage : 'error.secrets.testFailed' };
  }
  try {
    const result = await invoke('secrets:test', { ref });
    if (result.ok) return { ok: true };
    await invoke('secrets:delete', { ref }).catch(() => undefined);
    return { ok: false, messageKey: isKey(result.reason) ? result.reason : 'error.secrets.testFailed' };
  } catch (e) {
    await invoke('secrets:delete', { ref }).catch(() => undefined);
    return { ok: false, messageKey: e instanceof AppError && isKey(e.userMessage) ? e.userMessage : 'error.secrets.testFailed' };
  }
}

/** Menyimpan dan menguji API key Claude. */
export function connectClaude(key: string, acceptInsecure: boolean): Promise<ConnectResult> {
  return connectSecret('anthropic', key, acceptInsecure);
}
