import { AppError } from '@gerak/ipc-contract';
import { invoke } from '../lib/api';

/** `AppError.userMessage` atau alasan uji adalah kunci i18n; selain itu jatuh ke galat umum. */
const isKey = (v: string | undefined): v is string => typeof v === 'string' && /^[a-z]+(\.[A-Za-z]+)+$/.test(v);

export type ConnectResult = { ok: true } | { ok: false; messageKey: string };

/**
 * Menyimpan lalu menguji key Claude (dipakai Onboarding dan Pengaturan). Key yang ditolak/gagal diuji DIHAPUS dari
 * penyimpanan agar tidak tertinggal; galat dikembalikan sebagai kunci i18n.
 */
export async function connectClaude(key: string, acceptInsecure: boolean): Promise<ConnectResult> {
  try {
    await invoke('secrets:set', { ref: 'anthropic', key, ...(acceptInsecure ? { acceptInsecure: true } : {}) });
  } catch (e) {
    return { ok: false, messageKey: e instanceof AppError && isKey(e.userMessage) ? e.userMessage : 'error.secrets.testFailed' };
  }
  try {
    const result = await invoke('secrets:test', { ref: 'anthropic' });
    if (result.ok) return { ok: true };
    await invoke('secrets:delete', { ref: 'anthropic' }).catch(() => undefined);
    return { ok: false, messageKey: isKey(result.reason) ? result.reason : 'error.secrets.testFailed' };
  } catch (e) {
    await invoke('secrets:delete', { ref: 'anthropic' }).catch(() => undefined);
    return { ok: false, messageKey: e instanceof AppError && isKey(e.userMessage) ? e.userMessage : 'error.secrets.testFailed' };
  }
}
