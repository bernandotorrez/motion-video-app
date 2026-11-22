import { app, session, shell } from 'electron';
import { navigationContext } from './appOrigin';
import { ALLOWED_PERMISSIONS, isAllowedExternalUrl, isAppNavigation } from './policy';

/**
 * Pasang pengaman pada SEMUA webContents (termasuk jendela offscreen render nanti):
 * blokir navigasi keluar, blokir window.open/webview, link eksternal hanya https via browser sistem,
 * dan tolak semua izin perangkat yang tidak ada di allowlist.
 */
export function installSecurityGuards(): void {
  app.on('web-contents-created', (_event, contents) => {
    const ctx = navigationContext();

    const blockUnlessApp = (event: { preventDefault(): void }, url: string) => {
      if (!isAppNavigation(url, ctx)) event.preventDefault();
    };
    contents.on('will-navigate', blockUnlessApp);
    contents.on('will-redirect', blockUnlessApp);
    contents.on('will-attach-webview', (event) => event.preventDefault());

    contents.setWindowOpenHandler(({ url }) => {
      if (isAllowedExternalUrl(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });
  });

  void app.whenReady().then(() => {
    const ses = session.defaultSession;
    ses.setPermissionRequestHandler((_wc, permission, callback) =>
      callback(ALLOWED_PERMISSIONS.has(permission)),
    );
    ses.setPermissionCheckHandler((_wc, permission) => ALLOWED_PERMISSIONS.has(permission));
  });
}
