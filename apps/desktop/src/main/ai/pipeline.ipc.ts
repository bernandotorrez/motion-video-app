import { app } from 'electron';
import { join } from 'node:path';
import { AnthropicProvider, warmIconSearch, type LLMProvider } from '@gerak/ai';
import { AppError } from '@gerak/ipc-contract';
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
import { renderCriticFrames } from './criticFrames';
import { createPipelineService, type JobEmitter, type PipelineService } from './pipelineService';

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

/** Penyedia aktif dari settings + key tersimpan. Penyedia selain Anthropic belum punya adapter (T-051, profil kustom). */
export function makeProviderFactory(options: { fetch?: typeof fetch | undefined }): () => Promise<LLMProvider> {
  return async () => {
    if (settings().get().ai.provider !== 'anthropic') throw new AppError('VALIDATION', 'error.ai.providerNotReady');
    const apiKey = await secrets().get('anthropic');
    if (apiKey === undefined) throw new AppError('AUTH_INVALID', 'error.secrets.missing');
    return new AnthropicProvider({ apiKey, ...(options.fetch ? { fetch: options.fetch } : {}) });
  };
}

export function registerPipelineHandlers(options: { fetch?: typeof fetch | undefined } = {}): PipelineService {
  void warmIconSearch().catch((e: unknown) => logger.warn('[ai] gagal memanaskan indeks ikon', e instanceof Error ? e.name : 'error'));
  service = createPipelineService({
    projects: projectService(),
    settings: () => settings().get(),
    provider: makeProviderFactory(options),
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
    renderFrames: renderCriticFrames,
    emit: emitter,
    log: logger,
  });
  handle('ai:plan', (req) => pipeline().plan(req));
  handle('ai:generateScenes', (req) => pipeline().generateScenes(req));
  handle('ai:regenerateScene', (req) => pipeline().regenerateScene(req));
  handle('ai:chatEdit', (req) => pipeline().chatEdit(req));
  handle('ai:cancel', ({ jobId }) => pipeline().cancel(jobId));
  return service;
}
