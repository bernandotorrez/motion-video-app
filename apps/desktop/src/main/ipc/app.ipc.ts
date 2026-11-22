import { app } from 'electron';
import { handle } from './router';

export function registerAppHandlers(): void {
  handle('app:ping', ({ message }) => ({
    pong: `pong: ${message}`,
    at: new Date().toISOString(),
    appVersion: app.getVersion(),
  }));
}
