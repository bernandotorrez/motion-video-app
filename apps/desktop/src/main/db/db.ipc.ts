import { app } from 'electron';
import { join } from 'node:path';
import { handle } from '../ipc/router';
import { logger } from '../logging/logger';
import { openDatabase, type OpenedDatabase } from './database';
import { summarizeUsage } from './usageService';

let opened: OpenedDatabase | undefined;

/** Database indeks tunggal (hanya untuk modul main). */
export function database(): OpenedDatabase {
  if (!opened) throw new Error('initDatabase() belum dipanggil');
  return opened;
}

export function initDatabase(): OpenedDatabase {
  opened = openDatabase(join(app.getPath('userData'), 'gerak.db'), { log: logger });
  logger.info('[db] siap', { migrasiBaru: opened.migrationsApplied, dibangunUlang: opened.rebuilt });
  app.on('will-quit', () => opened?.close());
  return opened;
}

export function registerUsageHandlers(): void {
  handle('usage:summary', () => summarizeUsage(database().db));
}
