import { BrowserWindow } from 'electron';

/**
 * Jendela yang dilihat pengguna. Jendela offscreen (render ekspor, thumbnail) TIDAK termasuk: mereka tak punya UI, tak boleh
 * menjadi induk dialog, tak menerima event aplikasi, dan tak boleh dianggap "jendela utama masih ada".
 */
export const appWindows = (): BrowserWindow[] => BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && !w.webContents.isOffscreen());

/** Jendela yang paling pantas jadi induk dialog: yang fokus, atau jendela aplikasi pertama. */
export const dialogParent = (): BrowserWindow | undefined => {
  const focused = BrowserWindow.getFocusedWindow();
  return focused && !focused.webContents.isOffscreen() ? focused : appWindows()[0];
};
