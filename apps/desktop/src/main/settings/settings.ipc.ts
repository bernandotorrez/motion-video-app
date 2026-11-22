import { app } from 'electron';
import { join } from 'node:path';
import { broadcastEvent } from '../ipc/events';
import { handle } from '../ipc/router';
import { logger } from '../logging/logger';
import { createSettingsService, type SettingsService } from './settingsService';

let service: SettingsService | undefined;

/** Layanan settings tunggal; tersedia setelah `initSettings()`. Dipakai modul main lain (render, AI, proyek). */
export function settings(): SettingsService {
  if (!service) throw new Error('initSettings() belum dipanggil');
  return service;
}

/** Memuat settings (harus setelah `app.whenReady`: butuh `app.getPath('documents')`). */
export async function initSettings(): Promise<SettingsService> {
  const documents = join(app.getPath('documents'), 'Gerak Studio');
  service = createSettingsService({
    filePath: join(app.getPath('userData'), 'settings.json'),
    pathDefaults: { projectsDir: join(documents, 'Proyek'), outputDir: join(documents, 'Hasil') },
    onChange: (s) => broadcastEvent('settings:changed', s),
    log: logger,
  });
  await service.load();
  return service;
}

export function registerSettingsHandlers(): void {
  handle('settings:get', () => settings().get());
  handle('settings:set', (patch) => settings().set(patch));
  handle('settings:takeResetNotice', () => ({ reset: settings().takeResetNotice() }));
}
