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
import { initSettings, settings } from '../settings/settings.ipc';
import { createRenderWindow } from '../windows/renderWindow';
import { createJobHub } from './jobHub';
import type { McpServices } from './types';

const SHUTDOWN_WAIT_MS = 5000;

/**
 * Layanan mode MCP: HANYA yang dibutuhkan (pengaturan, database, proyek, aset, pustaka, render). Tanpa rahasia,
 * pipeline AI, suara, dan jendela utama. Semuanya memakai modul yang sama dengan Studio.
 */
export async function createMcpServices(): Promise<McpServices> {
  await initSettings();
  initDatabase();
  initProjects();
  initAssets();
  initUserLibrary();

  const jobs = createJobHub();
  const entitlements = () => currentEntitlements({ packaged: app.isPackaged, env: process.env });
  const render = createRenderService({
    projects: projectService(),
    settings: () => settings().get(),
    ffmpeg: () => resolveFfmpeg({ env: process.env, packaged: app.isPackaged, resourcesPath: process.resourcesPath, platform: process.platform }),
    createWindow: (size) => createRenderWindow(size),
    emit: jobs.emitter,
    entitlements,
    codeRunnable: (projectId) => codeGate().runnable(projectId),
    log: logger,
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
