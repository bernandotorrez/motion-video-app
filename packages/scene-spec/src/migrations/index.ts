import { ProjectDocument, type ProjectDocumentData } from '../document';
import { SPEC_VERSION } from '../primitives';

type Doc = Record<string, unknown>;
export type Migration = (doc: Doc) => Doc;

/**
 * Migrasi dari versi N ke N+1, kunci = N. Setiap migrasi WAJIB menaikkan `specVersion` dan punya fixture
 * `tests/fixtures/spec-v{N}.json` beserta tes round-trip (docs/03 aturan emas).
 */
export const migrations: Record<number, Migration> = {
  // v2 hanya menambah preset penekanan (sway, drift, dash-travel): dokumen v1 tetap sah apa adanya.
  1: (doc) => ({ ...doc, specVersion: 2 }),
  // v3 hanya menambah elemen `code`: dokumen v2 tetap sah apa adanya.
  2: (doc) => ({ ...doc, specVersion: 3 }),
};

export type MigrateErrorCode = 'NOT_AN_OBJECT' | 'NO_VERSION' | 'SPEC_TOO_NEW' | 'MISSING_MIGRATION' | 'INVALID';
export type MigrateResult =
  | { ok: true; doc: ProjectDocumentData; migratedFrom: number }
  | { ok: false; code: MigrateErrorCode; message: string; issues?: string[] };

/** Pembuat migrator dengan registri dan versi saat ini yang bisa diganti (untuk tes). */
export function createMigrator(registry: Record<number, Migration>, current: number, parse: (d: unknown) => MigrateResult) {
  return (input: unknown): MigrateResult => {
    if (typeof input !== 'object' || input === null || Array.isArray(input)) {
      return { ok: false, code: 'NOT_AN_OBJECT', message: 'Dokumen proyek harus berupa objek JSON' };
    }
    const from = (input as Doc)['specVersion'];
    if (typeof from !== 'number' || !Number.isInteger(from) || from < 1) {
      return { ok: false, code: 'NO_VERSION', message: 'Dokumen tidak memiliki specVersion yang valid' };
    }
    if (from > current) {
      return {
        ok: false,
        code: 'SPEC_TOO_NEW',
        message: `Proyek dibuat dengan format versi ${from}, sedangkan aplikasi ini hanya memahami sampai versi ${current}. Perbarui aplikasi.`,
      };
    }
    let doc: Doc = structuredClone(input) as Doc;
    for (let v = from; v < current; v++) {
      const step = registry[v];
      if (!step) return { ok: false, code: 'MISSING_MIGRATION', message: `Tidak ada migrasi dari versi ${v} ke ${v + 1}` };
      doc = step(doc);
      if (doc['specVersion'] !== v + 1) return { ok: false, code: 'INVALID', message: `Migrasi ${v}→${v + 1} tidak menaikkan specVersion` };
    }
    const parsed = parse(doc);
    return parsed.ok ? { ...parsed, migratedFrom: from } : parsed;
  };
}

const parseCurrent = (d: unknown): MigrateResult => {
  const r = ProjectDocument.safeParse(d);
  return r.success
    ? { ok: true, doc: r.data, migratedFrom: SPEC_VERSION }
    : { ok: false, code: 'INVALID', message: 'Dokumen tidak valid setelah migrasi', issues: r.error.issues.slice(0, 10).map((i) => `${i.path.join('/')}: ${i.message}`) };
};

/** Memigrasikan dokumen apa pun ke versi terkini lalu memvalidasinya. Idempoten untuk dokumen yang sudah terkini. */
export const migrate = createMigrator(migrations, SPEC_VERSION, parseCurrent);
