import { app } from 'electron';
import { AppError } from '@gerak/ipc-contract';
import { handle } from '../ipc/router';
import { logger } from '../logging/logger';
import { ASSET_SCHEME } from '../protocol/assetPath';
import { projectService } from '../projects/projects.ipc';
import { createRenderWindow } from '../windows/renderWindow';
import { createThumbnailService, type ThumbnailService } from './thumbnailService';

let service: ThumbnailService | undefined;

export function registerThumbnailHandlers(): ThumbnailService {
  service = createThumbnailService({
    projects: projectService(),
    createWindow: (size) => createRenderWindow(size),
    log: logger,
  });
  app.on('will-quit', () => service?.dispose());
  handle('thumbs:generate', async ({ projectId, doc }) => {
    if (doc.id !== projectId) throw new AppError('VALIDATION', 'error.ipc.validation');
    const r = await service!.generate(projectId, doc);
    return { scenes: r.scenes.map((s) => ({ sceneId: s.sceneId, url: `${ASSET_SCHEME}://${projectId}/${s.file}` })), posterUpdated: r.posterUpdated, rendered: r.rendered };
  });
  return service;
}
