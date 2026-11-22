import { mkdirSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { MIGRATIONS } from './migrations';
import * as schema from './schema';

export type AppDb = BetterSQLite3Database<typeof schema>;

export interface OpenedDatabase {
  db: AppDb;
  /** Koneksi mentah (pragma, transaksi manual, penutupan). */
  sqlite: Database.Database;
  /** true bila berkas lama rusak/terlalu baru lalu diganti baru: indeks perlu dibangun ulang (T-034). */
  rebuilt: boolean;
  /** Berapa migrasi yang dijalankan pada pembukaan ini (0 = sudah mutakhir). */
  migrationsApplied: number;
  close(): void;
}

export interface OpenOptions {
  migrations?: readonly string[];
  log?: { warn(...a: unknown[]): void };
  now?: () => Date;
}

class UnusableDatabaseError extends Error {}

/** Menerapkan migrasi yang belum berjalan, masing-masing dalam satu transaksi bersama kenaikan `user_version`. */
export function migrate(sqlite: Database.Database, migrations: readonly string[]): number {
  const current = sqlite.pragma('user_version', { simple: true }) as number;
  if (current > migrations.length) throw new UnusableDatabaseError(`user_version ${current} lebih baru dari aplikasi (${migrations.length})`);
  let applied = 0;
  for (let v = current; v < migrations.length; v += 1) {
    sqlite.transaction(() => {
      sqlite.exec(migrations[v]!);
      sqlite.pragma(`user_version = ${v + 1}`);
    })();
    applied += 1;
  }
  return applied;
}

function openOnce(filePath: string, migrations: readonly string[]): Omit<OpenedDatabase, 'rebuilt'> {
  const sqlite = new Database(filePath);
  try {
    sqlite.pragma('journal_mode = WAL');
    sqlite.pragma('foreign_keys = ON');
    sqlite.pragma('busy_timeout = 3000');
    const check = sqlite.pragma('quick_check', { simple: true });
    if (check !== 'ok') throw new UnusableDatabaseError(`quick_check: ${String(check)}`);
    const migrationsApplied = migrate(sqlite, migrations);
    return { db: drizzle(sqlite, { schema }), sqlite, migrationsApplied, close: () => sqlite.close() };
  } catch (e) {
    sqlite.close();
    throw e;
  }
}

/**
 * Membuka (atau membuat) `gerak.db` dan menjalankan migrasi. Karena DB hanyalah indeks (ADR-004), berkas yang
 * rusak atau dibuat aplikasi yang lebih baru dipindah ke `gerak.rusak-*.db` dan diganti DB baru, bukan membuat
 * aplikasi gagal start.
 */
export function openDatabase(filePath: string, options: OpenOptions = {}): OpenedDatabase {
  const migrations = options.migrations ?? MIGRATIONS;
  mkdirSync(dirname(filePath), { recursive: true });
  try {
    return { ...openOnce(filePath, migrations), rebuilt: false };
  } catch (e) {
    const recoverable = e instanceof UnusableDatabaseError || (e instanceof Error && /SQLITE_(NOTADB|CORRUPT)/.test((e as { code?: string }).code ?? ''));
    if (!recoverable) throw e;
    const stamp = (options.now ?? (() => new Date()))().toISOString().replace(/[:.]/g, '-');
    const backup = join(dirname(filePath), `gerak.rusak-${stamp}.db`);
    renameSync(filePath, backup);
    // File pendamping WAL/SHM milik DB lama harus ikut pergi agar tidak "menghidupkan" DB baru dengan sisa lama.
    for (const ext of ['-wal', '-shm']) {
      try {
        renameSync(`${filePath}${ext}`, `${backup}${ext}`);
      } catch {
        /* tidak ada */
      }
    }
    options.log?.warn(`[db] gerak.db tidak dapat dipakai (${e instanceof Error ? e.message : 'error'}); dipindah ke ${backup}`);
    return { ...openOnce(filePath, migrations), rebuilt: true };
  }
}
