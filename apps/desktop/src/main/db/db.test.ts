import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { getTableColumns, getTableName } from 'drizzle-orm';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { migrate, openDatabase } from './database';
import { MIGRATIONS } from './migrations';
import * as schema from './schema';

let dir: string;
let file: string;
const opened: { close(): void }[] = [];
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gerak-db-'));
  file = join(dir, 'gerak.db');
});
afterEach(async () => {
  for (const o of opened.splice(0)) {
    try {
      o.close();
    } catch {
      /* sudah tertutup */
    }
  }
  await rm(dir, { recursive: true, force: true });
});
const open = (o: Parameters<typeof openDatabase>[1] = {}) => {
  const d = openDatabase(file, o);
  opened.push(d);
  return d;
};

const NOW = '2026-11-22T10:00:00.000Z';
const project = (id: string, extra: Partial<typeof schema.projects.$inferInsert> = {}): typeof schema.projects.$inferInsert => ({
  id, title: `Proyek ${id}`, path: `/p/${id}`, aspect: '9:16', themeId: 'flat-2d', createdAt: NOW, updatedAt: NOW, ...extra,
});

describe('pembukaan & migrasi', () => {
  it('DB baru: membuat berkas, menjalankan semua migrasi, WAL dan foreign_keys aktif', () => {
    const d = open();
    expect(d.rebuilt).toBe(false);
    expect(d.migrationsApplied).toBe(MIGRATIONS.length);
    expect(d.sqlite.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length);
    expect(d.sqlite.pragma('journal_mode', { simple: true })).toBe('wal');
    expect(d.sqlite.pragma('foreign_keys', { simple: true })).toBe(1);
    const tables = d.sqlite.prepare("select name from sqlite_master where type='table' and name not like 'sqlite_%'").all().map((r) => (r as { name: string }).name).sort();
    expect(tables).toEqual(['brand_kits', 'projects', 'renders', 'templates', 'usage']);
  });

  it('dibuka lagi: migrasi tidak berjalan ulang dan data tetap', () => {
    const first = open();
    first.db.insert(schema.projects).values(project('a')).run();
    first.close();
    const second = open();
    expect(second.migrationsApplied).toBe(0);
    expect(second.db.select().from(schema.projects).all()).toHaveLength(1);
  });

  it('hanya migrasi baru yang dijalankan saat aplikasi naik versi', () => {
    open({ migrations: ['CREATE TABLE a (x integer);'] }).close();
    const d = open({ migrations: ['CREATE TABLE a (x integer);', 'CREATE TABLE b (y integer);'] });
    expect(d.migrationsApplied).toBe(1);
    expect(d.sqlite.pragma('user_version', { simple: true })).toBe(2);
  });

  it('migrasi yang gagal dibatalkan seluruhnya (tabel setengah jadi tidak tersisa, versi tidak naik)', () => {
    const sqlite = new Database(file);
    opened.push(sqlite);
    expect(() => migrate(sqlite, ['CREATE TABLE ok (x integer); CREATE TABLE ok (y integer);'])).toThrow();
    expect(sqlite.pragma('user_version', { simple: true })).toBe(0);
    expect(sqlite.prepare("select count(*) c from sqlite_master where name='ok'").get()).toEqual({ c: 0 });
  });
});

describe('pemulihan', () => {
  it.each([
    ['berkas bukan SQLite', async () => writeFile(file, 'ini bukan database sqlite, hanya teks '.repeat(50))],
    ['dibuat aplikasi yang lebih baru', async () => {
      const s = new Database(file);
      s.pragma('user_version = 99');
      s.close();
    }],
  ])('%s: dipindah ke gerak.rusak-*.db, DB baru dibuat, rebuilt=true', async (_name, corrupt) => {
    await corrupt();
    const warn = vi.fn();
    const d = open({ log: { warn }, now: () => new Date(NOW) });
    expect(d.rebuilt).toBe(true);
    expect(d.migrationsApplied).toBe(MIGRATIONS.length);
    expect(d.db.select().from(schema.projects).all()).toEqual([]);
    expect((await readdir(dir)).some((f) => f === 'gerak.rusak-2026-11-22T10-00-00-000Z.db')).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('kesalahan lain (mis. folder induk ternyata berkas) tidak dianggap "rusak" dan tidak memindahkan apa pun', async () => {
    await writeFile(join(dir, 'blok'), 'saya berkas, bukan folder');
    expect(() => openDatabase(join(dir, 'blok', 'x.db'))).toThrow();
    expect(await readdir(dir)).toEqual(['blok']);
  });
});

describe('skema', () => {
  const tables = [schema.projects, schema.usage, schema.renders, schema.brandKits, schema.templates];

  it('skema Drizzle sama dengan hasil migrasi (kolom, tipe, NOT NULL, kunci utama)', () => {
    const d = open();
    expect(tables.map(getTableName).sort()).toEqual(['brand_kits', 'projects', 'renders', 'templates', 'usage']);
    for (const table of tables) {
      const name = getTableName(table);
      const actual = d.sqlite.prepare(`PRAGMA table_info(${name})`).all() as { name: string; type: string; notnull: number; pk: number }[];
      const expected = Object.values(getTableColumns(table));
      expect(actual.map((c) => c.name).sort(), name).toEqual(expected.map((c) => c.name).sort());
      for (const col of expected) {
        const row = actual.find((c) => c.name === col.name)!;
        expect(row.type.toLowerCase(), `${name}.${col.name} tipe`).toBe(col.getSQLType());
        expect(Boolean(row.notnull) || Boolean(row.pk), `${name}.${col.name} not null`).toBe(col.notNull || col.primary);
        expect(Boolean(row.pk), `${name}.${col.name} pk`).toBe(col.primary);
      }
    }
  });

  it('path proyek unik', () => {
    const d = open();
    d.db.insert(schema.projects).values(project('a', { path: '/sama' })).run();
    expect(() => d.db.insert(schema.projects).values(project('b', { path: '/sama' })).run()).toThrow(/UNIQUE/);
  });

  it('menghapus proyek: render ikut terhapus, statistik usage tetap (project_id → NULL)', () => {
    const d = open();
    d.db.insert(schema.projects).values(project('a')).run();
    d.db.insert(schema.renders).values({ id: 'r1', projectId: 'a', preset: 'standard', status: 'done' }).run();
    d.db.insert(schema.usage).values({ projectId: 'a', provider: 'anthropic', model: 'm', createdAt: NOW, task: 'plan', inputTokens: 10 }).run();
    d.db.delete(schema.projects).where(eq(schema.projects.id, 'a')).run();
    expect(d.db.select().from(schema.renders).all()).toEqual([]);
    expect(d.db.select().from(schema.usage).all()).toMatchObject([{ projectId: null, inputTokens: 10, cachedTokens: 0, costUsdEstimate: 0 }]);
  });

  it('foreign key aktif: render untuk proyek yang tidak ada ditolak', () => {
    const d = open();
    expect(() => d.db.insert(schema.renders).values({ id: 'r', projectId: 'hantu', preset: 'x', status: 'queued' }).run()).toThrow(/FOREIGN KEY/);
  });

  it('nilai bawaan terisi dan status render dibatasi tipe', () => {
    const d = open();
    d.db.insert(schema.projects).values(project('a')).run();
    expect(d.db.select().from(schema.projects).get()).toMatchObject({ durationSec: 0, thumbPath: null, lastOpenedAt: null });
  });
});
