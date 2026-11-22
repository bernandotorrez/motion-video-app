import { app } from 'electron';
import { join } from 'node:path';
import { handle } from '../ipc/router';
import { logger } from '../logging/logger';
import { projectService } from '../projects/projects.ipc';
import { createDiskIllustrationCache } from '../ai/illustrationCache';
import { saveFromAsset, toSummary } from './saveFromAsset';
import { createUserLibrary, type UserLibrary } from './userLibrary';

let library: UserLibrary | undefined;

export function userLibrary(): UserLibrary {
  if (!library) throw new Error('initUserLibrary() belum dipanggil');
  return library;
}

export function initUserLibrary(): UserLibrary {
  library = createUserLibrary({ dir: join(app.getPath('userData'), 'library'), log: logger });
  return library;
}

export function registerLibraryHandlers(): void {
  const cache = createDiskIllustrationCache(join(app.getPath('userData'), 'illustrations'), logger);
  handle('library:list', async () => (await userLibrary().entries()).map(toSummary));
  handle('library:saveFromAsset', (input) => saveFromAsset({ projects: projectService(), library: userLibrary(), cache }, input));
  handle('library:remove', ({ id }) => userLibrary().remove(id));
}
