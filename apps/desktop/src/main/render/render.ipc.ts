import { app, dialog, Notification, shell } from 'electron';
import { projectService } from '../projects/projects.ipc';
import { settings } from '../settings/settings.ipc';
import { broadcastEvent } from '../ipc/events';
import { handle } from '../ipc/router';
import { logger } from '../logging/logger';
import { appWindows, dialogParent } from '../windows/appWindows';
import { createRenderWindow } from '../windows/renderWindow';
import { resolveFfmpeg } from './ffmpeg';
import { currentEntitlements } from '../license/entitlements';
import { codeGate } from '../projects/projects.ipc';
import { createRenderService, type RenderService } from './renderService';

let service: RenderService | undefined;

export function registerRenderHandlers(): RenderService {
  service = createRenderService({
    projects: projectService(),
    settings: () => settings().get(),
    ffmpeg: () => resolveFfmpeg({ env: process.env, packaged: app.isPackaged, resourcesPath: process.resourcesPath, platform: process.platform }),
    createWindow: (size) => createRenderWindow(size),
    entitlements: () => currentEntitlements({ packaged: app.isPackaged, env: process.env }),
    codeRunnable: (projectId) => codeGate().runnable(projectId),
    emit: {
      progress: (jobId, stage, pct, message) => broadcastEvent('job:progress', { jobId, stage, pct, ...(message !== undefined ? { message } : {}) }),
      delta: (jobId, kind, payload) => broadcastEvent('job:delta', { jobId, kind, payload }),
      done: (jobId, result) => broadcastEvent('job:done', { jobId, result }),
      error: (jobId, error) => broadcastEvent('job:error', { jobId, error }),
    },
    chooseSavePath: async (defaultPath) => {
      const parent = dialogParent();
      const options = { defaultPath, filters: [{ name: 'MP4', extensions: ['mp4'] }], properties: ['createDirectory', 'showOverwriteConfirmation'] as Array<'createDirectory' | 'showOverwriteConfirmation'> };
      const r = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
      return r.canceled ? undefined : r.filePath;
    },
    openPath: async (path) => void (await shell.openPath(path)),
    revealPath: (path) => shell.showItemInFolder(path),
    // Hanya bila tidak ada jendela yang fokus: pengguna yang sedang melihat panel antrean tak perlu diganggu.
    notify: ({ kind, title, fileName }) => {
      if (appWindows().some((w) => w.isFocused()) || !Notification.isSupported()) return;
      const id = settings().get().locale === 'id';
      const body = kind === 'done' ? (id ? `Video siap: ${fileName ?? ''}` : `Your video is ready: ${fileName ?? ''}`) : id ? 'Ekspor gagal. Buka Gerak Studio untuk mencoba lagi.' : 'Export failed. Open Gerak Studio to try again.';
      new Notification({ title, body }).show();
    },
    log: logger,
  });
  handle('render:start', (req) => service!.start(req));
  handle('render:estimate', (req) => service!.estimate(req));
  handle('render:pickOutput', (req) => service!.pickOutput(req));
  handle('render:openFile', (req) => service!.openFile(req));
  handle('render:exportCaptions', (req) => service!.exportCaptions(req));
  handle('render:cancel', ({ jobId }) => service!.cancel(jobId));
  return service;
}
