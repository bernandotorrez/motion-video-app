import { createCodeGate, type CodeGate } from './codeGate';
import { readCodeTrust, writeCodeTrust } from './codeTrust';
import { dialog, shell } from 'electron';
import { readFile } from 'node:fs/promises';
import { sql } from 'drizzle-orm';
import { database } from '../db/db.ipc';
import { projects } from '../db/schema';
import { handle } from '../ipc/router';
import { logger } from '../logging/logger';
import { registerAssetRoot, unregisterAssetRoot } from '../protocol/assetRoots';
import { settings } from '../settings/settings.ipc';
import { dialogParent } from '../windows/appWindows';
import { createProjectService, type ProjectService } from './projectService';
import { createTemplateService, type TemplateService } from './templateService';

let service: ProjectService | undefined;
let templatesSvc: TemplateService | undefined;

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
  templatesSvc = createTemplateService({
    db: database().db,
    projects: service,
    projectsDir: () => settings().get().projectsDir,
    pickGerakFile: async () => {
      const parent = dialogParent();
      const opts = { filters: [{ name: 'Gerak Archive', extensions: ['gerak', 'zip'] }], properties: ['openFile'] as Array<'openFile'> };
      const res = parent ? await dialog.showOpenDialog(parent, opts) : await dialog.showOpenDialog(opts);
      if (res.canceled || res.filePaths.length === 0) return undefined;
      return new Uint8Array(await readFile(res.filePaths[0]!));
    },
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
  handle('project:codeTrust', async ({ id }) => ({ trusted: await readCodeTrust(await projectService().folderOf(id)) }));
  handle('project:trustCode', async ({ id }) => {
    await writeCodeTrust(await projectService().folderOf(id), true);
    return { trusted: true as const };
  });
  handle('project:save', ({ id, doc }) => projectService().save(id, doc));
  handle('project:rename', ({ id, title }) => projectService().rename(id, title));
  handle('project:duplicate', ({ id }) => projectService().duplicate(id));
  handle('project:rescan', () => projectService().rebuildIndex());
  handle('project:delete', ({ id }) => projectService().delete(id));
  handle('project:listSnapshots', ({ id }) => projectService().listSnapshots(id));
  handle('project:createSnapshot', ({ id, label, doc }) => projectService().createSnapshot(id, { ...(label !== undefined ? { label } : {}), ...(doc !== undefined ? { doc } : {}) }));
  handle('project:restoreSnapshot', ({ id, snapshotId }) => projectService().restoreSnapshot(id, snapshotId));
  handle('template:list', () => templatesSvc!.list());
  handle('template:saveFromProject', ({ projectId, name }) => templatesSvc!.saveFromProject(projectId, name));
  handle('template:createProject', ({ templateId, title }) => templatesSvc!.createProject(templateId, title));
  handle('template:delete', ({ templateId }) => templatesSvc!.delete(templateId));
  handle('template:exportGerak', ({ projectId }) => templatesSvc!.exportGerak(projectId));
  handle('template:importGerak', (req) => templatesSvc!.importGerak(req));
}

let gate: CodeGate | undefined;
/** Gerbang menjalankan elemen code untuk semua jalur render di main (lihat codeGate.ts). */
export function codeGate(): CodeGate {
  gate ??= createCodeGate({ folderOf: (id) => projectService().folderOf(id), codeScenes: () => settings().get().ai.codeScenes });
  return gate;
}
