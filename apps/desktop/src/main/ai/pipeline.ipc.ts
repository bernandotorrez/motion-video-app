import { app } from 'electron';
import { join } from 'node:path';
import { warmIconSearch, type LLMProvider } from '@gerak/ai';
import { assetService } from '../assets/assets.ipc';
import { database } from '../db/db.ipc';
import { usage } from '../db/schema';
import { broadcastEvent } from '../ipc/events';
import { handle } from '../ipc/router';
import { userLibrary } from '../library/library.ipc';
import { logger } from '../logging/logger';
import { projectService } from '../projects/projects.ipc';
import { secrets } from '../secrets/secrets.ipc';
import { settings } from '../settings/settings.ipc';
import { createDiskIllustrationCache } from './illustrationCache';
import { createCriticFrameRenderer } from './criticFrames';
import { gateRenderWindow } from '../projects/codeGate';
import { codeGate } from '../projects/projects.ipc';
import { brandKitService } from '../brandKit/brandKit.ipc';
import { formatBrandKitPromptAddendum } from '../brandKit/brandKitService';
import { currentEntitlements } from '../license/entitlements';
import { createRenderWindow } from '../windows/renderWindow';
import { createCodeSmokeTester } from './codeSmokeTester';
import { createPipelineService, type JobEmitter, type PipelineService } from './pipelineService';
import { buildProviderFromSettings, listModelsForSettings, probeAndSaveProfile } from './providerFactory';

let service: PipelineService | undefined;

export const emitter: JobEmitter = {
  progress: (jobId, stage, pct, message) => broadcastEvent('job:progress', { jobId, stage, pct, ...(message !== undefined ? { message } : {}) }),
  delta: (jobId, kind, payload) => broadcastEvent('job:delta', { jobId, kind, payload }),
  done: (jobId, result) => broadcastEvent('job:done', { jobId, result }),
  error: (jobId, error) => broadcastEvent('job:error', { jobId, error }),
};

export function pipeline(): PipelineService {
  if (!service) throw new Error('registerPipelineHandlers() belum dipanggil');
  return service;
}

/** Penyedia aktif dari settings + key tersimpan (Anthropic, Google Gemini, atau profil kustom). */
export function makeProviderFactory(options: { fetch?: typeof fetch | undefined }): () => Promise<LLMProvider> {
  return () => buildProviderFromSettings(settings().get(), secrets(), options);
}

export function registerPipelineHandlers(options: { fetch?: typeof fetch | undefined } = {}): PipelineService {
  void warmIconSearch().catch((e: unknown) => logger.warn('[ai] gagal memanaskan indeks ikon', e instanceof Error ? e.name : 'error'));
  service = createPipelineService({
    projects: projectService(),
    settings: () => settings().get(),
    provider: makeProviderFactory(options),
    brandKitPrompt: () => {
      const kit = brandKitService().getDefault();
      return kit ? formatBrandKitPromptAddendum(kit) : undefined;
    },
    recordUsage: (row) => {
      try {
        database().db.insert(usage).values({ ...row, createdAt: new Date().toISOString() }).run();
      } catch (e) {
        // Statistik adalah indeks tambahan (ADR-004): gagal mencatat tidak boleh menggagalkan generasi.
        logger.warn('[ai] gagal mencatat usage', e instanceof Error ? e.name : 'error');
      }
    },
    illustration: {
      cache: createDiskIllustrationCache(join(app.getPath('userData'), 'illustrations'), logger),
      // SVG hasil AI masuk lewat jalur impor yang sama dengan berkas pengguna: disanitasi DOMPurify, dihitung hash, dedupe.
      register: async (projectId, name, record) => {
        const outcome = await assetService().importBytes(projectId, name, new TextEncoder().encode(record.svg));
        return outcome.ok ? { ref: outcome.ref } : undefined;
      },
    },
    userLibrary: {
      items: () => userLibrary().items(),
      svgOf: (id) => userLibrary().svgOf(id),
      importSvg: async (projectId, name, svg) => {
        const outcome = await assetService().importBytes(projectId, name, new TextEncoder().encode(svg));
        return outcome.ok ? { ref: outcome.ref } : undefined;
      },
    },
    renderFrames: createCriticFrameRenderer(async (size) => gateRenderWindow(await createRenderWindow(size), codeGate())),
    entitlements: () => currentEntitlements({ packaged: app.isPackaged, env: process.env }),
    // Uji asap elemen code: jendela render kecil tersembunyi, dipakai ulang selama satu generate.
    codeSmoke: (project) =>
      createCodeSmokeTester({
        project,
        openHiddenRuntime: () => createRenderWindow({ width: 360, height: Math.max(1, Math.round((360 * project.settings.height) / project.settings.width)) }),
      }),
    emit: emitter,
    log: logger,
  });
  handle('ai:plan', (req) => pipeline().plan(req));
  handle('ai:generateScenes', (req) => pipeline().generateScenes(req));
  handle('ai:regenerateScene', (req) => pipeline().regenerateScene(req));
  handle('ai:chatEdit', (req) => pipeline().chatEdit(req));
  handle('ai:cancel', ({ jobId }) => pipeline().cancel(jobId));
  handle('ai:listModels', (req) => listModelsForSettings(settings().get(), secrets(), req, options));
  handle('ai:probeProfile', ({ profileId }) => probeAndSaveProfile(settings(), secrets(), profileId, options));
  handle('ai:improvePrompt', (req) => pipeline().improvePrompt(req));
  handle('ai:suggestHooks', (req) => pipeline().suggestHooks(req));
  handle('ai:generateVariations', (req) => pipeline().generateVariations(req));
  return service;
}
