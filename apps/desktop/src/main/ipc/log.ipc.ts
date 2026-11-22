import { logger } from '../logging/logger';
import { handle } from './router';

export function registerLogHandlers(): void {
  handle('log:report', ({ level, message, stack, source }) => {
    // Redaksi terjadi di hook logger; di sini cukup meneruskan apa adanya.
    logger[level]('[renderer]', source ?? '', message, stack ?? '');
  });
}
