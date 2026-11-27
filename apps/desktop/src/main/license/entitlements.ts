/**
 * Hak fitur Pro (ADR-008), dicek di main. Verifikasi lisensi sungguhan belum ada (T-172), jadi build terpaket selalu
 * tidak Pro; saat pengembangan/E2E, `GERAK_DEV_PRO=1` menyalakannya. T-172 mengganti isi fungsi ini.
 */
export interface Entitlements {
  pro: boolean;
}

export function currentEntitlements(opts: { packaged: boolean; env: Record<string, string | undefined> }): Entitlements {
  if (opts.packaged) return { pro: false };
  return { pro: opts.env['GERAK_DEV_PRO'] === '1' };
}
