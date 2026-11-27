import { app, nativeImage } from 'electron';
import { AppError } from '@gerak/ipc-contract';
import { handle } from '../ipc/router';
import { logger } from '../logging/logger';
import { ASSET_SCHEME } from '../protocol/assetPath';
import { codeGate, projectService } from '../projects/projects.ipc';
import { gateRenderWindow } from '../projects/codeGate';
import { createRenderWindow } from '../windows/renderWindow';
import { generateCoversForProject } from './coverGenerator';
import { createThumbnailService, type ThumbnailService } from './thumbnailService';

let service: ThumbnailService | undefined;

export function registerThumbnailHandlers(): ThumbnailService {
  service = createThumbnailService({
    projects: projectService(),
    createWindow: async (size) => gateRenderWindow(await createRenderWindow(size), codeGate()),
    log: logger,
  });
  app.on('will-quit', () => service?.dispose());
  handle('thumbs:generate', async ({ projectId, doc }) => {
    if (doc.id !== projectId) throw new AppError('VALIDATION', 'error.ipc.validation');
    const r = await service!.generate(projectId, doc);
    return { scenes: r.scenes.map((s) => ({ sceneId: s.sceneId, url: `${ASSET_SCHEME}://${projectId}/${s.file}` })), posterUpdated: r.posterUpdated, rendered: r.rendered };
  });
  handle('thumbs:generateCovers', async ({ projectId, doc, titleOverride }) => {
    if (doc.id !== projectId) throw new AppError('VALIDATION', 'error.ipc.validation');
    if (doc.scenes.length === 0) throw new AppError('VALIDATION', 'error.render.empty');
    const projectDir = await projectService().folderOf(projectId);
    return generateCoversForProject({
      projectDir,
      doc,
      titleOverride,
      capturePngAt: async (adaptedDoc, frame, size) => {
        const win = gateRenderWindow(await createRenderWindow(size), codeGate());
        try {
          await win.load(adaptedDoc);
          await win.seek(frame);
          const { bitmap } = await win.capture();
          return nativeImage.createFromBitmap(bitmap, size).toPNG();
        } finally {
          win.dispose();
        }
      },
    });
  });
  return service;
}
