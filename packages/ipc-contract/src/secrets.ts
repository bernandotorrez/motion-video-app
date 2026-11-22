import { z } from 'zod';

export const BUILTIN_SECRET_PROVIDERS = ['anthropic', 'google', 'elevenlabs'] as const;

/**
 * Rujukan rahasia: penyedia bawaan, atau `profile:<id>` untuk key profil AI kustom (docs/04 §1.4).
 * Nilai rahasia TIDAK pernah ada di skema output channel mana pun; renderer hanya bisa menulis, menanyakan
 * keberadaan, dan menghapus.
 */
export const SecretRef = z.union([
  z.enum(BUILTIN_SECRET_PROVIDERS),
  z.string().regex(/^profile:[a-z0-9-]{1,40}$/, 'rujukan profil harus "profile:<id>"'),
]);
export type SecretRefData = z.infer<typeof SecretRef>;

/** Key dari clipboard sering membawa spasi/baris baru di ujung; dipangkas, lalu tidak boleh ada spasi di tengah. */
export const SecretValue = z
  .string()
  .trim()
  .min(8)
  .max(512)
  .regex(/^[\x21-\x7E]+$/, 'key tidak boleh memuat spasi atau karakter kontrol');

export const SecretsBackend = z.enum(['os-keychain', 'basic-text', 'unavailable']);
export type SecretsBackendData = z.infer<typeof SecretsBackend>;

export const SecretsStatus = z.object({
  /** `os-keychain`: Keychain/DPAPI/libsecret. `basic-text`: Linux tanpa keyring (enkripsi lemah, perlu persetujuan). */
  backend: SecretsBackend,
});

export const SecretTestResult = z.object({
  ok: z.boolean(),
  /** Kunci i18n penjelasan bila gagal (mis. `error.secrets.invalidKey`). */
  reason: z.string().optional(),
});
