import { app } from 'electron';
import { assetService } from '../assets/assets.ipc';
import { handle } from '../ipc/router';
import { projectService } from '../projects/projects.ipc';
import { resolveFfmpeg } from '../render/ffmpeg';
import { secrets } from '../secrets/secrets.ipc';
import { settings } from '../settings/settings.ipc';
import { createVoiceService } from './voiceService';

export function registerVoiceHandlers(options: { fetch?: typeof fetch | undefined } = {}) {
  const svc = createVoiceService({
    settings: () => settings().get(),
    secrets: secrets(),
    projects: projectService(),
    assets: assetService(),
    ffmpeg: () => resolveFfmpeg({ env: process.env, packaged: app.isPackaged, resourcesPath: process.resourcesPath, platform: process.platform }),
    fetch: options.fetch,
  });

  handle('tts:listVoices', (req) => svc.listVoices(req));
  handle('tts:previewVoice', (req) => svc.previewVoice(req));
  handle('tts:generateVoice', (req) => svc.generateVoice(req));
  handle('audio:listLibrary', () => svc.listAudioLibrary());
  handle('audio:previewBuiltin', (req) => svc.previewBuiltin(req));
  handle('audio:attachMusic', (req) => svc.attachMusic(req));
  handle('audio:addSfx', (req) => svc.addSfx(req));
  handle('audio:detectBeats', (req) => svc.detectBeats(req));
  return svc;
}
