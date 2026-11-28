import type { LibraryItem } from '@gerak/ai';
import { AppError, Settings, type CreateProjectInputData, type ProjectSummaryData, type SettingsData } from '@gerak/ipc-contract';
import { createEmptyProject, type ProjectDocumentData } from '@gerak/scene-spec';
import { createCodeGate } from '../../projects/codeGate';
import { createVoiceService } from '../../tts/voiceService';
import { createJobHub } from '../jobHub';
import type { McpServices } from '../types';

/** Penyimpanan proyek di memori untuk tes alat MCP (tanpa Electron/disk). */
export interface FakeStore {
  docs: Map<string, ProjectDocumentData>;
  saves: number;
  snapshots: string[];
}

export interface FakeOptions {
  pro?: boolean;
  codeScenes?: 'auto' | 'off';
  userItems?: LibraryItem[];
  docs?: ProjectDocumentData[];
  settings?: Partial<SettingsData>;
  /** SVG pustaka pengguna menurut id (untuk materialisasi `libraryId` pengguna). */
  userSvg?: Record<string, string>;
}

/** `McpServices` palsu: proyek di memori, entitlements dan pengaturan bisa diatur; bagian lain diganti per tes lewat `over`. */
export function fakeServices(opts: FakeOptions = {}, over: Partial<McpServices> = {}): { services: McpServices; store: FakeStore } {
  const store: FakeStore = { docs: new Map((opts.docs ?? []).map((d) => [d.id, structuredClone(d)])), saves: 0, snapshots: [] };
  let n = 0;
  const settings = (): SettingsData => {
    const base = Settings.parse({});
    return { ...base, ...opts.settings, ai: { ...base.ai, codeScenes: opts.codeScenes ?? 'auto', ...(opts.settings?.ai ?? {}) } };
  };
  const open = async (id: string) => {
    const doc = store.docs.get(id);
    if (!doc) throw new AppError('NOT_FOUND', 'error.project.notFound');
    return structuredClone(doc);
  };
  const projects = {
    async list(): Promise<ProjectSummaryData[]> {
      return [...store.docs.values()].map((d) => ({
        id: d.id, title: d.meta.title, aspect: d.settings.aspect, themeId: d.settings.themeId,
        durationSec: d.scenes.reduce((s, sc) => s + sc.durationInFrames, 0) / d.settings.fps, createdAt: d.meta.createdAt, updatedAt: d.meta.updatedAt,
      }));
    },
    async create(input: CreateProjectInputData) {
      const doc = createEmptyProject({ title: input.title, aspect: input.aspect, themeId: input.themeId as never, id: `fake${++n}`, seed: 1, ...(input.brief !== undefined ? { brief: input.brief } : {}), ...(input.language ? { language: input.language } : {}) });
      store.docs.set(doc.id, structuredClone(doc));
      return doc;
    },
    open,
    async save(id: string, doc: ProjectDocumentData) {
      if (!store.docs.has(id)) throw new AppError('NOT_FOUND', 'error.project.notFound');
      store.docs.set(id, structuredClone(doc));
      store.saves += 1;
      return { savedAt: '2026-11-27T00:00:00.000Z' };
    },
    async createSnapshot(id: string) {
      store.snapshots.push(id);
      return { id: `snap${store.snapshots.length}` };
    },
    async folderOf(id: string) {
      return `/tmp/gerak-fake/${id}`;
    },
  };
  const assets = {
    importFiles: async () => [],
    async importBytes(projectId: string, name: string, bytes: Uint8Array) {
      if (!store.docs.has(projectId)) throw new AppError('NOT_FOUND', 'error.project.notFound');
      const isAudio = name.endsWith('.wav') || name.endsWith('.mp3');
      if (!isAudio) {
        const text = new TextDecoder().decode(bytes);
        if (/<script|\son\w+\s*=/i.test(text)) return { ok: false as const, name, reason: 'error.asset.unsafeSvg' };
      }
      let h = 0;
      for (const b of bytes) h = (Math.imul(h, 31) + b) >>> 0;
      const id = `a-${h.toString(16).padStart(8, '0')}`;
      const ext = name.endsWith('.wav') ? 'wav' : name.endsWith('.mp3') ? 'mp3' : 'svg';
      return { ok: true as const, duplicate: false, ref: { id, kind: (isAudio ? 'audio' : 'svg') as 'audio' | 'svg', path: `assets/${id}.${ext}`, sha256: '0'.repeat(64), bytes: bytes.length, name } };
    },
  };
  const voice = createVoiceService({
    settings,
    secrets: { get: async () => undefined },
    projects,
    assets,
    ffmpeg: () => undefined,
  });
  const services = {
    projects,
    assets: assets as never,
    userLibrary: { items: async () => opts.userItems ?? [], svgOf: async (id: string) => opts.userSvg?.[id] } as never,
    settings,
    entitlements: () => ({ pro: opts.pro === true }),
    codeGate: createCodeGate({ folderOf: async (id) => `/tmp/gerak-fake/${id}`, codeScenes: () => opts.codeScenes ?? 'auto' }),
    render: undefined as never,
    jobs: createJobHub(),
    voice,
    hasTtsKey: async () => false,
    frames: undefined as never,
    now: () => new Date('2026-11-27T00:00:00.000Z'),
    newId: () => `id${++n}`,
    async shutdown() {
      /* tak ada yang berjalan */
    },
    ...over,
  } as McpServices;
  return { services, store };
}

export const textOf = (r: { content: { type: string; text?: string }[] }): string => r.content.map((c) => c.text ?? '').join('\n');
export const ctxFor = (services: McpServices) => ({ services, signal: new AbortController().signal, progress: () => undefined });
