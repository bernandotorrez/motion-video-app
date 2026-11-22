import { invoke } from './api';

/** Meneruskan error tak tertangani di renderer ke log di main (diredaksi di sana). */
export function installErrorReporting(): void {
  const report = (message: string, stack: string | undefined, source: string) => {
    void invoke('log:report', { level: 'error', message: message.slice(0, 2000), ...(stack ? { stack: stack.slice(0, 8000) } : {}), source }).catch(
      () => undefined, // jangan membuat error baru saat melaporkan error
    );
  };
  window.addEventListener('error', (e) => report(e.message, e.error instanceof Error ? e.error.stack : undefined, 'window.error'));
  window.addEventListener('unhandledrejection', (e) => {
    const reason: unknown = e.reason;
    report(reason instanceof Error ? reason.message : String(reason), reason instanceof Error ? reason.stack : undefined, 'unhandledrejection');
  });
}
