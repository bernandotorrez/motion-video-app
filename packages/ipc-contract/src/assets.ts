import { z } from 'zod';
import { AssetRef } from '@gerak/scene-spec';

/** Hasil impor satu berkas. `reason` = kunci i18n (`error.asset.*`). */
export const ImportOutcome = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), ref: AssetRef, duplicate: z.boolean() }),
  z.object({ ok: z.literal(false), name: z.string(), reason: z.string() }),
]);

export const ImportResult = z.object({
  /** Pengguna menutup dialog tanpa memilih. */
  cancelled: z.boolean(),
  outcomes: z.array(ImportOutcome),
});
export type ImportResultData = z.infer<typeof ImportResult>;

/** Batas satu berkas lewat IPC (sama dengan batas terbesar per jenis di main). */
export const MAX_IMPORT_BYTES = 25 * 1024 * 1024;
