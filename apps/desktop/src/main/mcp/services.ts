import { randomUUID } from 'node:crypto';
import { app } from 'electron';
import { createCodeSmokeTester } from '../ai/codeSmokeTester';
import { createCriticFrameRenderer } from '../ai/criticFrames';
import { assetService, initAssets } from '../assets/assets.ipc';
import { initDatabase } from '../db/db.ipc';
import { initUserLibrary, userLibrary } from '../library/library.ipc';
import { currentEntitlements } from '../license/entitlements';
import { logger } from '../logging/logger';
import { gateRenderWindow } from '../projects/codeGate';
import { codeGate, initProjects, projectService } from '../projects/projects.ipc';
import { resolveFfmpeg } from '../render/ffmpeg';
import { createRenderService } from '../render/renderService';
import { initSecrets, secrets } from '../secrets/secrets.ipc';
import { initSettings, settings } from '../settings/settings.ipc';
import { createVoiceService } from '../tts/voiceService';
import { createRenderWindow } from '../windows/renderWindow';
import { createJobHub } from './jobHub';
import type { McpServices } from './types';

const SHUTDOWN_WAIT_MS = 5000;

/**
 * Layanan mode MCP: memakai modul yang sama dengan Studio (pengaturan, database, proyek, aset, pustaka, audio/TTS,
 * dan render) tanpa jendela utama. Kunci rahasia hanya dibaca internal oleh TTS dan tidak pernah dikembalikan ke klien.
 */
export async function createMcpServices(): Promise<McpServices> {
  await initSettings();
  initDatabase();
  initProjects();
  initAssets();
  initUserLibrary();
  initSecrets();

  const jobs = createJobHub();
  const entitlements = () => currentEntitlements({ packaged: app.isPackaged, env: process.env });
  const ffmpeg = () => resolveFfmpeg({ env: process.env, packaged: app.isPackaged, resourcesPath: process.resourcesPath, platform: process.platform });
  const render = createRenderService({
    projects: projectService(),
    settings: () => settings().get(),
    ffmpeg,
    createWindow: (size) => createRenderWindow(size),
    emit: jobs.emitter,
    entitlements,
    codeRunnable: (projectId) => codeGate().runnable(projectId),
    log: logger,
  });
  const voice = createVoiceService({
    settings: () => settings().get(),
    secrets: secrets(),
    projects: projectService(),
    assets: assetService(),
    ffmpeg,
  });

  return {
    projects: projectService(),
    assets: assetService(),
    userLibrary: userLibrary(),
    settings: () => settings().get(),
    entitlements,
    codeGate: codeGate(),
    render,
    jobs,
    voice,
    async hasTtsKey(provider) {
      if (process.env['AI_REPLAY'] === '1') return true;
      const key = await secrets().get(provider === 'elevenlabs' ? 'elevenlabs' : 'google').catch(() => undefined);
      return Boolean(key);
    },
    frames: createCriticFrameRenderer(async (size) => gateRenderWindow(await createRenderWindow(size), codeGate())),
    // Sama dengan jalur GUI: jendela kecil tersembunyi, hanya hidup selama satu pemeriksaan adegan.
    codeSmoke: (project) =>
      createCodeSmokeTester({
        project,
        openHiddenRuntime: () => createRenderWindow({ width: 360, height: Math.max(1, Math.round((360 * project.settings.height) / project.settings.width)) }),
      }),
    now: () => new Date(),
    newId: () => randomUUID(),
    async shutdown() {
      for (const id of jobs.active()) render.cancel(id);
      await Promise.race([render.whenIdle(), new Promise<void>((r) => setTimeout(r, SHUTDOWN_WAIT_MS))]);
    },
  };
}
