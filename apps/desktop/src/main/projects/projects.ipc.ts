import { shell } from 'electron';
import { sql } from 'drizzle-orm';
import { database } from '../db/db.ipc';
import { projects } from '../db/schema';
import { handle } from '../ipc/router';
import { logger } from '../logging/logger';
import { registerAssetRoot, unregisterAssetRoot } from '../protocol/assetRoots';
import { settings } from '../settings/settings.ipc';
import { createProjectService, type ProjectService } from './projectService';

let service: ProjectService | undefined;

export function projectService(): ProjectService {
  if (!service) throw new Error('initProjects() belum dipanggil');
  return service;
}

export function initProjects(): ProjectService {
  service = createProjectService({
    db: database().db,
    projectsDir: () => settings().get().projectsDir,
    trash: (path) => shell.trashItem(path),
    registerAssetRoot,
    unregisterAssetRoot,
    copySuffix: () => (settings().get().locale === 'en' ? 'copy' : 'salinan'),
    log: logger,
  });
  service.registerRoots();
  // DB baru (hilang/rusak) → bangun ulang indeks dari folder proyek (ADR-004). Dijalankan di latar: tidak menahan start.
  const empty = database().db.select({ n: sql<number>`count(*)` }).from(projects).get()?.n === 0;
  if (empty || database().rebuilt) {
    void service
      .rebuildIndex()
      .then((r) => logger.info('[projects] indeks dibangun ulang', r))
      .catch((e: unknown) => logger.error('[projects] gagal membangun ulang indeks', e));
  }
  return service;
}

export function registerProjectHandlers(): void {
  handle('project:list', ({ query }) => projectService().list(query));
  handle('project:create', (input) => projectService().create(input));
  handle('project:open', ({ id }) => projectService().open(id));
  handle('project:save', ({ id, doc }) => projectService().save(id, doc));
  handle('project:rename', ({ id, title }) => projectService().rename(id, title));
  handle('project:duplicate', ({ id }) => projectService().duplicate(id));
  handle('project:rescan', () => projectService().rebuildIndex());
  handle('project:delete', ({ id }) => projectService().delete(id));
}
