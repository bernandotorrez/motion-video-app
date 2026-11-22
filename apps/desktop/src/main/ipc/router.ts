import { app, ipcMain, type IpcMainInvokeEvent } from 'electron';
import { AppError, fail, type ChannelName } from '@gerak/ipc-contract';
import { logger } from '../logging/logger';
import { navigationContext } from '../security/appOrigin';
import { isAppNavigation } from '../security/policy';
import { executeChannel, type Handler } from './execute';

/** Hanya frame utama halaman aplikasi sendiri yang boleh memanggil IPC. */
export function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  const frame = event.senderFrame;
  if (!frame || frame !== event.sender.mainFrame) return false;
  return isAppNavigation(frame.url, navigationContext());
}

/** Mendaftarkan handler untuk satu channel yang sudah didefinisikan di `@gerak/ipc-contract`. */
export function handle<C extends ChannelName>(channel: C, handler: Handler<C>): void {
  ipcMain.handle(channel, (event, raw: unknown) => {
    if (!isTrustedSender(event)) {
      return fail(new AppError('FORBIDDEN', 'error.ipc.forbidden').toData());
    }
    return executeChannel(channel, handler, raw, {
      exposeDetail: !app.isPackaged,
      onUnexpectedError: (error) => logger.error(`[ipc] error tak terduga di ${channel}`, error),
    });
  });
}
