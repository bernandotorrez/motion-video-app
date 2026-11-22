import { dialog, nativeImage } from 'electron';
import { dialogParent } from '../windows/appWindows';
import { handle } from '../ipc/router';
import { logger } from '../logging/logger';
import { projectService } from '../projects/projects.ipc';
import { createAssetService, type AssetService } from './assetService';
import { sanitizeSvgInMain } from './svgSanitizer';

let service: AssetService | undefined;

export function assetService(): AssetService {
  if (!service) throw new Error('initAssets() belum dipanggil');
  return service;
}

const THUMB_WIDTH = 256;

export function initAssets(): AssetService {
  service = createAssetService({
    folderOf: (id) => projectService().folderOf(id),
    sanitizeSvg: sanitizeSvgInMain,
    makeThumbnail: async (bytes) => {
      const image = nativeImage.createFromBuffer(Buffer.from(bytes));
      if (image.isEmpty()) return undefined;
      const { width } = image.getSize();
      return new Uint8Array(image.resize({ width: Math.min(THUMB_WIDTH, width) }).toPNG());
    },
    log: logger,
  });
  return service;
}

export function registerAssetHandlers(): void {
  handle('asset:pick', async ({ projectId }) => {
    await projectService().folderOf(projectId); // proyek harus ada sebelum dialog dibuka
    const parent = dialogParent();
    const options = {
      properties: ['openFile', 'multiSelections'] as Array<'openFile' | 'multiSelections'>,
      filters: [
        { name: 'Gambar, SVG, Lottie, font', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'json', 'ttf', 'otf', 'woff', 'woff2'] },
      ],
    };
    const picked = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
    if (picked.canceled || picked.filePaths.length === 0) return { cancelled: true, outcomes: [] };
    return { cancelled: false, outcomes: await assetService().importFiles(projectId, picked.filePaths) };
  });
  handle('asset:importBytes', ({ projectId, name, data }) => assetService().importBytes(projectId, name, data));
}
