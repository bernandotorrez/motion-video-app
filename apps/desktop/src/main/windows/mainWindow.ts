import { join } from 'node:path';
import { BrowserWindow } from 'electron';
import { APP_NAME, DEFAULT_WINDOW, MIN_WINDOW, WINDOW_BACKGROUND } from '../../shared/appInfo';
import { entryTarget } from './entries';

export function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    title: APP_NAME,
    width: DEFAULT_WINDOW.width,
    height: DEFAULT_WINDOW.height,
    minWidth: MIN_WINDOW.width,
    minHeight: MIN_WINDOW.height,
    backgroundColor: WINDOW_BACKGROUND,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      navigateOnDragDrop: false,
    },
  });

  win.once('ready-to-show', () => win.show());

  const target = entryTarget('renderer');
  if ('url' in target) void win.loadURL(target.url);
  else void win.loadFile(target.file);

  return win;
}
