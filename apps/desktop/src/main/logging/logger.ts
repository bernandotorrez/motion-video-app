import { join } from 'node:path';
import { app } from 'electron';
import log from 'electron-log/main';
import { redactDeep } from './redact';
import { rotateLogFiles } from './rotate';

export const LOG_FILE_NAME = 'main.log';
const MAX_SIZE = 5 * 1024 * 1024;
const KEEP_FILES = 5;

export function logsDir(): string {
  return join(app.getPath('userData'), 'logs');
}

/** Menyiapkan log berkas (rotasi 5 × 5 MB) dengan redaksi wajib, dan menangkap error tak tertangani. */
export function initLogging(): void {
  log.transports.file.resolvePathFn = () => join(logsDir(), LOG_FILE_NAME);
  log.transports.file.maxSize = MAX_SIZE;
  log.transports.file.archiveLogFn = (oldFile) => rotateLogFiles(oldFile.path, KEEP_FILES);
  log.transports.console.level = app.isPackaged ? false : 'debug';

  // Semua data log melewati redaksi sebelum sampai ke transport mana pun.
  log.hooks.push((message) => ({ ...message, data: message.data.map((d) => redactDeep(d)) }));

  // Error tak tertangani di main (uncaughtException & unhandledRejection) dicatat, tanpa dialog.
  log.errorHandler.startCatching({ showDialog: false });
}

export const logger = log;
