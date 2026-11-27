import { AppError } from '@gerak/ipc-contract';

/** Pesan untuk agen (bukan kunci i18n): menyebut penyebab dan jalan keluarnya. */
const MESSAGES: Record<string, string> = {
  'error.render.busy': 'This project is already being exported (in Gerak Studio or another session). Wait for that export to finish, then try again.',
  'error.render.empty': 'The project has no scenes yet. Add scenes with gerak_write_scene first.',
  'error.render.ffmpegMissing': 'The ffmpeg component was not found, so no video can be exported. The user needs to reinstall Gerak Studio.',
  'error.render.codeNotRunnable':
    'The project contains code elements that have not been approved yet (the user approves them by opening the project in Gerak Studio) or code scenes are turned off in Settings. Call gerak_render again with stripCode: true to export without them.',
  'error.render.codeScenePro': 'The project contains code elements, a Pro feature. Call gerak_render again with stripCode: true, or replace them with built-in elements.',
  'error.render.codeSceneFailed': 'A code element failed to draw during export. Check it with gerak_preview_frames, fix it with gerak_edit_scene, or export with stripCode: true.',
  'error.render.cannotWrite': 'The renders folder of the project cannot be written to. The user needs to check the folder permissions.',
  'error.render.failed': 'The export failed. Try again; if it keeps failing, ask the user to lower the number of render workers in Settings.',
  'error.render.cancelled': 'The render was cancelled.',
};

/** Galat render (`AppError` atau `AppErrorData` dari job) → teks agen; kunci tak dikenal tampil apa adanya. */
export function renderErrorText(e: { code: string; userMessage: string }): string {
  return e.code === 'CANCELLED' ? MESSAGES['error.render.cancelled']! : (MESSAGES[e.userMessage] ?? `${e.code}: ${e.userMessage}`);
}

export const isAppError = (e: unknown): e is AppError => e instanceof AppError;
