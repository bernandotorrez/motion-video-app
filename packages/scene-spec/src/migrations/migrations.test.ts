import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createMigrator, migrate, type MigrateResult } from './index';
import { SPEC_VERSION } from '../primitives';
import { ProjectDocument } from '../document';

const fixture = (): Record<string, unknown> =>
  JSON.parse(readFileSync(new URL('../../../../tests/fixtures/spec-v1.json', import.meta.url), 'utf8'));

describe('migrate (registri nyata)', () => {
  it('dokumen v1 dimigrasikan ke versi terkini (v2: preset gerak, v3: elemen code; tanpa ubah isi) dan idempoten', () => {
    const first = migrate(fixture());
    expect(first).toMatchObject({ ok: true, migratedFrom: 1, doc: { specVersion: SPEC_VERSION } });
    if (!first.ok) return;
    // Migrasi hanya menaikkan versi: isi identik dengan dokumen v1 yang sama.
    expect(first.doc).toEqual(ProjectDocument.parse({ ...fixture(), specVersion: SPEC_VERSION }));
    const second = migrate(first.doc);
    expect(second).toMatchObject({ ok: true, migratedFrom: SPEC_VERSION });
    expect(second.ok && JSON.stringify(second.doc)).toBe(JSON.stringify(first.doc));
  });

  it('fixture v2 (memakai dash-travel/drift) dimigrasikan ke v3 tanpa ubah isi', () => {
    const v2 = JSON.parse(readFileSync(new URL('../../../../tests/fixtures/spec-v2.json', import.meta.url), 'utf8'));
    const r = migrate(v2);
    expect(r).toMatchObject({ ok: true, migratedFrom: 2, doc: { specVersion: 3 } });
    expect(r.ok && r.doc).toEqual(ProjectDocument.parse({ ...v2, specVersion: 3 }));
  });

  it('fixture v3 (memakai elemen code) lolos apa adanya', () => {
    const v3 = JSON.parse(readFileSync(new URL('../../../../tests/fixtures/spec-v3-code.json', import.meta.url), 'utf8'));
    expect(migrate(v3)).toMatchObject({ ok: true, migratedFrom: 3 });
  });

  it('tidak mengubah dokumen masukan', () => {
    const input = fixture();
    const copy = structuredClone(input);
    migrate(input);
    expect(input).toEqual(copy);
  });

  it('versi lebih baru dari aplikasi → SPEC_TOO_NEW dengan pesan yang jelas', () => {
    const r = migrate({ ...fixture(), specVersion: SPEC_VERSION + 1 });
    expect(r).toMatchObject({ ok: false, code: 'SPEC_TOO_NEW' });
    expect(!r.ok && r.message).toMatch(/Perbarui aplikasi/);
  });

  it('bukan objek, tanpa versi, atau versi tak wajar', () => {
    expect(migrate(null)).toMatchObject({ code: 'NOT_AN_OBJECT' });
    expect(migrate([])).toMatchObject({ code: 'NOT_AN_OBJECT' });
    expect(migrate({})).toMatchObject({ code: 'NO_VERSION' });
    expect(migrate({ specVersion: '1' })).toMatchObject({ code: 'NO_VERSION' });
    expect(migrate({ specVersion: 0 })).toMatchObject({ code: 'NO_VERSION' });
    expect(migrate({ specVersion: 1.5 })).toMatchObject({ code: 'NO_VERSION' });
  });

  it('dokumen v1 yang rusak dilaporkan INVALID beserta ringkasan isu', () => {
    const bad = fixture();
    (bad['settings'] as Record<string, unknown>)['fps'] = 29;
    const r = migrate(bad);
    expect(r).toMatchObject({ ok: false, code: 'INVALID' });
    expect(!r.ok && r.issues?.join(' ')).toContain('settings');
  });
});

describe('createMigrator (rantai migrasi)', () => {
  const accept = (d: unknown): MigrateResult => ({ ok: true, doc: d as never, migratedFrom: 0 });

  it('menjalankan migrasi berurutan v1→v2→v3 dan mengembalikan versi asal', () => {
    const run = createMigrator(
      { 1: (d) => ({ ...d, specVersion: 2, a: 1 }), 2: (d) => ({ ...d, specVersion: 3, b: 2 }) },
      3,
      accept,
    );
    const r = run({ specVersion: 1 });
    expect(r).toMatchObject({ ok: true, migratedFrom: 1, doc: { specVersion: 3, a: 1, b: 2 } });
  });

  it('migrasi yang hilang dalam rantai dilaporkan', () => {
    const run = createMigrator({ 2: (d) => ({ ...d, specVersion: 3 }) }, 3, accept);
    expect(run({ specVersion: 1 })).toMatchObject({ ok: false, code: 'MISSING_MIGRATION' });
  });

  it('migrasi yang lupa menaikkan specVersion terdeteksi', () => {
    const run = createMigrator({ 1: (d) => ({ ...d }) }, 2, accept);
    expect(run({ specVersion: 1 })).toMatchObject({ ok: false, code: 'INVALID' });
  });

  it('dokumen yang sudah terkini tidak menjalankan migrasi apa pun', () => {
    let calls = 0;
    const run = createMigrator({ 1: (d) => (calls++, { ...d, specVersion: 2 }) }, 2, accept);
    expect(run({ specVersion: 2 })).toMatchObject({ ok: true, migratedFrom: 2 });
    expect(calls).toBe(0);
  });
});
