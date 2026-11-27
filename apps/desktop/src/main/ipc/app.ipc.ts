import { app } from 'electron';
import { currentEntitlements } from '../license/entitlements';
import { handle } from './router';

export function registerAppHandlers(): void {
  handle('app:entitlements', () => currentEntitlements({ packaged: app.isPackaged, env: process.env }));
  handle('app:ping', ({ message }) => ({
    pong: `pong: ${message}`,
    at: new Date().toISOString(),
    appVersion: app.getVersion(),
  }));
}
