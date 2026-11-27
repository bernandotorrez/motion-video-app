import { AIError, createMemoryIllustrationCache, iconKeySet, warmIconSearch, type LLMProvider, type StreamChunk, type StructuredRequest, type StructuredResult } from '@gerak/ai';
import { AppError, Settings, type AppErrorData } from '@gerak/ipc-contract';
import { createEmptyProject, validateDocument, type ProjectDocumentData, type SceneData } from '@gerak/scene-spec';
import { beforeAll, describe, expect, it } from 'vitest';
import { createPipelineService, toAppError, upsertScene, type JobEmitter, type UsageRow } from './pipelineService';

// Fixture bersama paket ai (jalur relatif: tidak diekspor sebagai API publik).
import { animateResponses } from '../../../../../packages/ai/src/stages/__fixtures__/animateCase';
import { ILLUSTRATE_GOOD } from '../../../../../packages/ai/src/stages/__fixtures__/illustrateCase';
import { PLAN_RESPONSE } from '../../../../../packages/ai/src/stages/__fixtures__/planCase';
import { SEGMENT_RESPONSE, SEGMENT_SCRIPT } from '../../../../../packages/ai/src/stages/__fixtures__/segmentCase';

const PROJECT_ID = 'proj1';
const USER_ITEM = { id: 'user/kapal-jong-12345678', kind: 'prop' as const, tags: { id: ['kapal', 'jong', 'layar'], en: ['ship', 'boat', 'sail'] }, description: 'Kapal jong Nusantara dengan dua layar anyaman', parts: [{ id: 'sail-front' }] };

// Indeks ikon (muat JSON ±800 KB + bangun Fuse) lambat saat mesin sibuk; siapkan di depan agar tidak memakan batas waktu tes pertama.
beforeAll(async () => {
  await Promise.all([iconKeySet(), warmIconSearch()]);
}, 60_000);

function makeProject(over: Partial<{ brief: string; withStoryboard: boolean }> = {}): ProjectDocumentData {
  const doc = createEmptyProject({ title: 'Langit', brief: over.brief ?? 'Jelaskan kenapa langit biru', aspect: '9:16', themeId: 'kids-cartoon', id: PROJECT_ID, seed: 3, now: new Date('2026-11-22T00:00:00Z') });
  if (over.withStoryboard) {
    doc.storyboard = PLAN_RESPONSE.scenes.map((d, order) => ({ id: `sb${order + 1}`, order, title: d.title, narration: d.narration, ...(d.onScreenText ? { onScreenText: d.onScreenText } : {}), visualIntent: d.visualIntent, ...(d.layoutHint ? { layoutHint: d.layoutHint } : {}), targetDurationSec: d.targetDurationSec, status: 'approved' as const }));
  }
  return doc;
}

class Store {
  doc: ProjectDocumentData;
  saves = 0;
  constructor(doc: ProjectDocumentData) {
    this.doc = structuredClone(doc);
  }
  open = async (id: string) => {
    if (id !== PROJECT_ID) throw new AppError('NOT_FOUND', 'error.project.notFound');
    return structuredClone(this.doc);
  };
  save = async (_id: string, doc: ProjectDocumentData) => {
    this.saves += 1;
    this.doc = structuredClone(doc);
  };
}

interface Ev {
  kind: 'progress' | 'delta' | 'done' | 'error';
  jobId: string;
  data: unknown;
}
function recorder() {
  const events: Ev[] = [];
  const emit: JobEmitter = {
    progress: (jobId, stage, pct, message) => events.push({ kind: 'progress', jobId, data: { stage, pct, message } }),
    delta: (jobId, kind, payload) => events.push({ kind: 'delta', jobId, data: { kind, payload } }),
    done: (jobId, result) => events.push({ kind: 'done', jobId, data: result }),
    error: (jobId, error) => events.push({ kind: 'error', jobId, data: error }),
  };
  return { events, emit, of: (kind: Ev['kind']) => events.filter((e) => e.kind === kind) };
}

const userText = (req: StructuredRequest<unknown>) => req.messages.map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n');

interface FakeOptions {
  regen?: Record<string, unknown>;
  critic?: unknown | ((req: StructuredRequest<unknown>) => unknown);
  scene?: (req: StructuredRequest<unknown>, index: number, call: number) => Promise<Partial<StructuredResult>> | Partial<StructuredResult>;
}
/** Penyedia palsu: PLAN lewat aliran, SEGMENT/ANIMATE/REPAIR lewat `structured`. */
function fakeProvider(storyboard: ProjectDocumentData['storyboard'], options: FakeOptions = {}) {
  const responses = animateResponses();
  const calls: StructuredRequest<unknown>[] = [];
  let illustrationCalls = 0;
  const regenCalls: StructuredRequest<unknown>[] = [];
  const provider = {
    id: 'anthropic',
    async *streamStructured(): AsyncGenerator<StreamChunk> {
      const text = JSON.stringify(PLAN_RESPONSE);
      for (let i = 0; i < text.length; i += 200) yield { type: 'text', text: text.slice(i, i + 200) };
      yield { type: 'done', usage: { input: 1000, output: 800, cacheRead: 0, cacheWrite: 500 }, stopReason: 'end_turn' };
    },
    async structured(req: StructuredRequest<unknown>, signal?: AbortSignal): Promise<StructuredResult> {
      const call = calls.push(req) - 1;
      if (req.schemaName === 'StoryboardSceneDraft') {
        regenCalls.push(req);
        const draft = options.regen ?? { title: 'Judul baru', narration: 'Narasi baru yang singkat.', onScreenText: 'Teks baru', visualIntent: 'New visual.', layoutHint: 'split', targetDurationSec: 5 };
        return { data: draft, rawText: JSON.stringify(draft), usage: { input: 40, output: 30 }, stopReason: 'end_turn' };
      }
      if (req.schemaName === 'IllustrationOutput') {
        illustrationCalls += 1;
        // Palet tema interim = bg, bg2, ink, accent, surface: petakan token contoh ke yang tersedia.
        const svg = ILLUSTRATE_GOOD.svg.replaceAll('--p-accent2', '--p-bg2').replaceAll('--p-primary', '--p-accent');
        return { data: { ...ILLUSTRATE_GOOD, svg }, rawText: '{}', usage: { input: 300, output: 900 }, stopReason: 'end_turn' };
      }
      if (req.schemaName === 'SegmentOutput') {
        return { data: SEGMENT_RESPONSE, rawText: JSON.stringify(SEGMENT_RESPONSE), usage: { input: 500, output: 300 }, stopReason: 'end_turn' };
      }
      if (req.schemaName === 'CriticOutput') {
        const baseCritic = {
          scores: { composition: 4, depth: 4, readability: 4, themeFit: 4, polish: 4 },
          reasons: { composition: 'ok', depth: 'ok', readability: 'ok', themeFit: 'ok', polish: 'ok' },
          verdict: 'pass',
          issues: [],
          patch: [],
        };
        const criticData = typeof options.critic === 'function' ? options.critic(req) : (options.critic ?? baseCritic);
        return { data: criticData, rawText: JSON.stringify(criticData), usage: { input: 1200, output: 150 }, stopReason: 'end_turn' };
      }
      const index = storyboard.findIndex((s) => userText(req).includes(JSON.stringify(s.title)));
      if (signal?.aborted) throw new AIError('CANCELLED', 'dibatalkan');
      const r = options.scene ? await options.scene(req, index, call) : { data: responses[index] };
      const data = 'data' in r ? r.data : undefined;
      return { data, rawText: r.rawText ?? JSON.stringify(data), usage: r.usage ?? { input: 100, output: 50, cacheRead: 10, cacheWrite: 5 }, stopReason: r.stopReason ?? 'end_turn' };
    },
  } as unknown as LLMProvider;
  return { provider, calls, regenCalls, illustrationCalls: () => illustrationCalls };
}

function setup(over: { regenDraft?: Record<string, unknown>; critic?: FakeOptions['critic']; criticMode?: 'off' | 'fast' | 'full'; renderFrames?: boolean; project?: ProjectDocumentData; scene?: FakeOptions['scene']; provider?: () => Promise<LLMProvider>; illustration?: boolean; registerFails?: boolean; userLibrary?: boolean } = {}) {
  const project = over.project ?? makeProject({ withStoryboard: true });
  const store = new Store(project);
  const rec = recorder();
  const usage: UsageRow[] = [];
  const registered: { name: string; svg: string }[] = [];
  const fake = fakeProvider(project.storyboard, { ...(over.scene ? { scene: over.scene } : {}), ...(over.regenDraft ? { regen: over.regenDraft } : {}), ...(over.critic ? { critic: over.critic } : {}) });
  let n = 0;
  const service = createPipelineService({
    projects: store,
    settings: () => Settings.parse({ ...(over.criticMode ? { ai: { criticMode: over.criticMode } } : {}) }),
    provider: over.provider ?? (async () => fake.provider),
    recordUsage: (row) => usage.push(row),
    ...(over.renderFrames ? { renderFrames: async () => ['AA==', 'AA==', 'AA=='] } : {}),
    ...(over.illustration
      ? {
          illustration: {
            cache: createMemoryIllustrationCache(),
            // Seperti `assetService.importBytes`: isi yang sama (hash sama) menghasilkan referensi yang sama.
            register: async (_projectId: string, name: string, record: { svg: string }) => {
              if (over.registerFails) return undefined;
              let index = registered.findIndex((r) => r.svg === record.svg);
              if (index < 0) index = registered.push({ name, svg: record.svg }) - 1;
              return { ref: { id: `aset${index + 1}`, kind: 'svg' as const, path: `assets/${name}`, sha256: 'a'.repeat(64), bytes: record.svg.length, name } };
            },
          },
        }
      : {}),
    ...(over.userLibrary
      ? {
          userLibrary: {
            items: async () => [USER_ITEM],
            svgOf: async (id: string) => (id === USER_ITEM.id ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>' : undefined),
            importSvg: async (_p: string, name: string) => ({ ref: { id: 'asetuser', kind: 'svg' as const, path: `assets/${name}`, sha256: 'b'.repeat(64), bytes: 10, name } }),
          },
        }
      : {}),
    emit: rec.emit,
    newJobId: () => `job${++n}`,
    now: () => new Date('2026-11-22T01:00:00Z'),
  });
  return { service, store, rec, usage, fake, registered };
}

const plan = { projectId: PROJECT_ID, durationSec: 30, quality: 'balanced' as const, replace: false };
const gen = { projectId: PROJECT_ID, quality: 'balanced' as const };

describe('ai:plan', () => {
  it('mengembalikan jobId segera, mengalirkan adegan, lalu menyimpan storyboard ke proyek (scenes dikosongkan)', async () => {
    const { service, store, rec, usage } = setup({ project: makeProject() });
    const { jobId } = await service.plan(plan);
    expect(jobId).toBe('job1');
    await service.whenIdle();
    const deltas = rec.of('delta').map((e) => (e.data as { kind: string; payload: { index: number; title: string } }));
    expect(deltas.map((d) => d.kind)).toEqual(Array(6).fill('storyboard-scene'));
    expect(deltas.map((d) => d.payload.title)).toEqual(PLAN_RESPONSE.scenes.map((s) => s.title));
    expect(store.doc.storyboard).toHaveLength(6);
    expect(store.doc.storyboard.every((s) => s.status === 'draft')).toBe(true);
    expect(store.doc.storyboard.map((s) => s.order)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(new Set(store.doc.storyboard.map((s) => s.id)).size).toBe(6);
    expect(store.doc.scenes).toEqual([]);
    expect(rec.of('done')[0]).toMatchObject({ jobId, data: { kind: 'plan', title: 'Kenapa Langit Biru?', sceneCount: 6 } });
    expect(rec.of('error')).toEqual([]);
    const pcts = rec.of('progress').map((e) => (e.data as { pct: number }).pct);
    expect(pcts.at(-1)).toBe(100);
    expect([...pcts].sort((a, b) => a - b)).toEqual(pcts);
    expect(usage).toHaveLength(1);
    expect(usage[0]).toMatchObject({ projectId: PROJECT_ID, provider: 'anthropic', model: 'claude-sonnet-5-5', task: 'plan', inputTokens: 1000, outputTokens: 800 });
    expect(usage[0]!.costUsdEstimate).toBeGreaterThan(0);
  });

  it('proyek yang sudah punya adegan butuh replace:true (adegan lama tidak dibuang diam-diam)', async () => {
    const withScene = makeProject({ withStoryboard: true });
    withScene.scenes = [{ ...(animateResponses()[0] as object), id: 'sc1', storyboardId: 'sb1' } as unknown as SceneData];
    const a = setup({ project: withScene });
    await expect(a.service.plan(plan)).rejects.toMatchObject({ code: 'VALIDATION', userMessage: 'error.ai.hasScenes' });
    expect(a.store.saves).toBe(0);
    const b = setup({ project: withScene });
    await b.service.plan({ ...plan, replace: true });
    await b.service.whenIdle();
    expect(b.store.doc.scenes).toEqual([]);
  });

  it('brief kosong → VALIDATION; brief dari meta proyek dipakai bila request tidak memberi brief', async () => {
    const empty = setup({ project: makeProject({ brief: '  ' }) });
    await expect(empty.service.plan(plan)).rejects.toMatchObject({ userMessage: 'error.ai.noBrief' });
    const ok = setup({ project: makeProject({ brief: 'ide dari meta' }) });
    await ok.service.plan(plan);
    await ok.service.whenIdle();
    expect(ok.rec.of('done')).toHaveLength(1);
  });

  it('naskah sendiri → SEGMENT: narasi adegan = irisan naskah asli', async () => {
    const { service, store, rec } = setup({ project: makeProject() });
    await service.plan({ ...plan, script: SEGMENT_SCRIPT });
    await service.whenIdle();
    expect(rec.of('error')).toEqual([]);
    expect(rec.of('done')[0]!.data).toMatchObject({ kind: 'plan', sceneCount: SEGMENT_RESPONSE.scenes.length });
    const squash = (t: string) => t.replace(/\s+/g, ' ').trim();
    expect(squash(store.doc.storyboard.map((s) => s.narration).join(' '))).toBe(squash(SEGMENT_SCRIPT));
  });

  it('error penyedia (key belum diisi) muncul langsung dari pemanggilan, tanpa job', async () => {
    const { service, rec } = setup({ provider: async () => { throw new AppError('AUTH_INVALID', 'error.secrets.missing'); } });
    await expect(service.plan(plan)).rejects.toMatchObject({ code: 'AUTH_INVALID' });
    expect(rec.events).toEqual([]);
  });

  it('proyek tidak ada → NOT_FOUND', async () => {
    const { service } = setup();
    await expect(service.plan({ ...plan, projectId: 'x' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('ai:generateScenes', () => {
  it('semua adegan disimpan berurutan, status storyboard ready, valid terhadap skema, usage per adegan dicatat', async () => {
    const { service, store, rec, usage } = setup();
    await service.generateScenes(gen);
    await service.whenIdle();
    expect(rec.of('error')).toEqual([]);
    expect(rec.of('done')[0]!.data).toMatchObject({ kind: 'scenes', ready: 6, error: 0, cancelled: 0, total: 6 });
    expect(store.doc.scenes.map((s) => s.storyboardId)).toEqual(['sb1', 'sb2', 'sb3', 'sb4', 'sb5', 'sb6']);
    expect(store.doc.storyboard.every((s) => s.status === 'ready')).toBe(true);
    expect(validateDocument(store.doc).ok).toBe(true);
    expect(usage).toHaveLength(6);
    expect(usage.every((u) => u.task === 'animate' && u.cachedTokens === 10)).toBe(true);
    const results = rec.of('delta').map((e) => (e.data as { payload: { status: string; sceneId: string } }).payload);
    expect(results).toHaveLength(6);
    expect(results.every((r) => r.status === 'ready' && r.sceneId.length > 0)).toBe(true);
  });

  it('subset: hanya adegan yang diminta diganti; adegan lain dan statusnya utuh', async () => {
    const project = makeProject({ withStoryboard: true });
    const keep = { ...(animateResponses()[0] as object), id: 'lama', storyboardId: 'sb1' } as unknown as SceneData;
    project.scenes = [keep];
    project.storyboard[0]!.status = 'ready';
    const { service, store } = setup({ project });
    await service.generateScenes({ ...gen, storyboardIds: ['sb3'] });
    await service.whenIdle();
    expect(store.doc.scenes.map((s) => s.storyboardId)).toEqual(['sb1', 'sb3']);
    expect(store.doc.scenes[0]!.id).toBe('lama');
    expect(store.doc.storyboard.map((s) => s.status)).toEqual(['ready', 'approved', 'ready', 'approved', 'approved', 'approved']);
  });

  it('keluaran rusak diperbaiki; yang tetap rusak jadi adegan cadangan berstatus error (proyek tetap valid)', async () => {
    const responses = animateResponses();
    const bad = (i: number) => ({ ...(responses[i] as object), recipe: 'tidak-ada' });
    const { service, store, rec } = setup({
      scene: (req, index) => {
        const repair = (req.system ?? []).some((b) => b.text.startsWith('REPAIR MODE'));
        if (index === 1) return { data: repair ? responses[1] : bad(1) }; // diperbaiki
        if (index === 4) return { data: bad(4) }; // tidak pernah beres
        return { data: responses[index] };
      },
    });
    await service.generateScenes(gen);
    await service.whenIdle();
    expect(rec.of('done')[0]!.data).toMatchObject({ ready: 5, error: 1 });
    const byId = (id: string) => store.doc.scenes.find((s) => s.storyboardId === id)!;
    expect(byId('sb2').recipe).toBe('cutaway-diagram');
    expect(byId('sb5').recipe).toBe('quote-kinetic');
    expect(store.doc.storyboard.map((s) => s.status)).toEqual(['ready', 'ready', 'ready', 'ready', 'error', 'ready']);
    expect(validateDocument(store.doc).ok).toBe(true);
    const repaired = rec.of('delta').map((e) => (e.data as { payload: { storyboardId: string; repairRounds: number } }).payload).find((p) => p.storyboardId === 'sb2');
    expect(repaired?.repairRounds).toBe(1);
  });

  it('auto-fix deterministik dijalankan sebelum disimpan (elemen masuk terlalu mepet akhir adegan dimajukan)', async () => {
    const responses = animateResponses();
    const late = structuredClone(responses[0]) as unknown as { durationInFrames: number; elements: { id: string; from: number; type: string; transform: object }[] };
    late.elements.push({ id: 'terlambat', type: 'shape', shape: 'rect', name: 'terlambat', from: late.durationInFrames - 4, transform: { x: 0, y: 0, width: 80, height: 80 } } as never);
    const { service, store, rec } = setup({ scene: (_r, index) => ({ data: index === 0 ? late : responses[index] }) });
    await service.generateScenes({ ...gen, storyboardIds: ['sb1'] });
    await service.whenIdle();
    const saved = store.doc.scenes[0]!.elements.find((e) => e.id === 'terlambat')!;
    expect(saved.from).toBe(late.durationInFrames - 36);
    expect((rec.of('delta')[0]!.data as { payload: { fixes: number } }).payload.fixes).toBeGreaterThan(0);
  });

  it('edit pengguna saat generasi berjalan TIDAK tertimpa (baca-ubah-tulis per adegan)', async () => {
    // `s` dipakai di dalam callback yang baru jalan setelah `setup` selesai.
    const s = setup({
      scene: (_r, index) => {
        if (index === 2) s.store.doc.meta.title = 'Judul baru dari pengguna';
        return { data: animateResponses()[index] };
      },
    });
    const { store } = s;
    await s.service.generateScenes(gen);
    await s.service.whenIdle();
    expect(store.doc.meta.title).toBe('Judul baru dari pengguna');
    expect(store.doc.scenes).toHaveLength(6);
  });

  it('tanpa storyboard → VALIDATION; id storyboard tak dikenal → NOT_FOUND', async () => {
    await expect(setup({ project: makeProject() }).service.generateScenes(gen)).rejects.toMatchObject({ userMessage: 'error.ai.noStoryboard' });
    await expect(setup().service.generateScenes({ ...gen, storyboardIds: ['tidak-ada'] })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('kegagalan tulis satu adegan dilaporkan sebagai error job, bukan diam-diam', async () => {
    const s = setup();
    let failOnce = true;
    const original = s.store.save;
    s.store.save = async (id, doc) => {
      if (failOnce) {
        failOnce = false;
        throw new AppError('DISK_FULL', 'error.project.diskFull');
      }
      return original(id, doc);
    };
    await s.service.generateScenes(gen);
    await s.service.whenIdle();
    expect(s.rec.of('error')[0]!.data).toMatchObject({ code: 'DISK_FULL' });
    // Adegan lain tetap tersimpan.
    expect(s.store.doc.scenes.length).toBeGreaterThanOrEqual(5);
  });
});

describe('ai:regenerateScene', () => {
  const regen = { projectId: PROJECT_ID, storyboardId: 'sb3', quality: 'balanced' as const };

  it('HANYA adegan target berubah (judul, narasi, teks, visual, layout, durasi); status target kembali draft; adegan lain & animasi utuh', async () => {
    const project = makeProject({ withStoryboard: true });
    project.storyboard.forEach((x) => (x.status = 'ready'));
    project.scenes = [{ ...(animateResponses()[2] as object), id: 'anim3', storyboardId: 'sb3' } as unknown as SceneData];
    const s = setup({ project });
    const before = structuredClone(s.store.doc);
    const { jobId } = await s.service.regenerateScene({ ...regen, instruction: 'lebih santai' });
    await s.service.whenIdle();
    expect(jobId).toBe('job1');
    expect(s.rec.of('error')).toEqual([]);
    expect(s.rec.of('done')[0]!.data).toMatchObject({ kind: 'regenerate', storyboardId: 'sb3', warnings: [] });
    const after = s.store.doc.storyboard;
    expect(after[2]).toMatchObject({ id: 'sb3', order: 2, title: 'Judul baru', narration: 'Narasi baru yang singkat.', onScreenText: 'Teks baru', visualIntent: 'New visual.', layoutHint: 'split', targetDurationSec: 5, status: 'draft' });
    for (const i of [0, 1, 3, 4, 5]) expect(after[i]).toEqual(before.storyboard[i]);
    expect(s.store.doc.scenes).toEqual(before.scenes);
    expect(s.fake.regenCalls).toHaveLength(1);
    expect(userText(s.fake.regenCalls[0]!)).toContain('lebih santai');
    expect(s.usage.map((u) => [u.task, u.model])).toEqual([['regenerate', 'claude-sonnet-5-5']]);
  });

  it('edit pengguna pada adegan LAIN selama AI bekerja tidak tertimpa', async () => {
    const s = setup();
    const original = s.fake.provider.structured.bind(s.fake.provider);
    s.fake.provider.structured = async (req, signal) => {
      s.store.doc.storyboard[0]!.title = 'Judul diedit pengguna';
      return original(req, signal);
    };
    await s.service.regenerateScene(regen);
    await s.service.whenIdle();
    expect(s.store.doc.storyboard[0]!.title).toBe('Judul diedit pengguna');
    expect(s.store.doc.storyboard[2]!.title).toBe('Judul baru');
  });

  it('opsional onScreenText/layoutHint dari AI yang kosong menghapus nilai lama (bukan menyisakannya)', async () => {
    const s = setup({ regenDraft: { title: 'T', narration: 'N pendek.', visualIntent: 'V', targetDurationSec: 5 } });
    await s.service.regenerateScene(regen);
    await s.service.whenIdle();
    expect(s.store.doc.storyboard[2]).not.toHaveProperty('onScreenText');
    expect(s.store.doc.storyboard[2]).not.toHaveProperty('layoutHint');
  });

  it('id storyboard tak ada → NOT_FOUND; sibuk → busy; tanpa key → error langsung', async () => {
    await expect(setup().service.regenerateScene({ ...regen, storyboardId: 'x' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const busy = setup({ scene: async (_r, i) => { await gate; return { data: animateResponses()[i] }; } });
    await busy.service.generateScenes({ ...gen, storyboardIds: ['sb1'] });
    await expect(busy.service.regenerateScene(regen)).rejects.toMatchObject({ userMessage: 'error.ai.busy' });
    release();
    await busy.service.whenIdle();
    const noKey = setup({ provider: async () => { throw new AppError('AUTH_INVALID', 'error.secrets.missing'); } });
    await expect(noKey.service.regenerateScene(regen)).rejects.toMatchObject({ code: 'AUTH_INVALID' });
  });

  it('penyedia gagal → job:error dan proyek tidak berubah', async () => {
    const s = setup();
    s.fake.provider.structured = async () => {
      throw new AIError('RATE_LIMITED', 'x', { retryable: true });
    };
    const before = structuredClone(s.store.doc);
    await s.service.regenerateScene(regen);
    await s.service.whenIdle();
    expect(s.rec.of('error')[0]!.data).toMatchObject({ code: 'RATE_LIMITED', retryable: true });
    expect(s.store.doc).toEqual(before);
  });
});

describe('AI Illustrator di pipeline', () => {
  const requestScene = (index: number) => {
    const scene = structuredClone(animateResponses()[index]) as unknown as { elements: unknown[] };
    scene.elements.push({
      id: 'kapal', type: 'illustration', name: 'kapal', from: 10, transform: { x: 0, y: 0, width: 560, height: 400 },
      source: { request: 'Kapal jong Nusantara dengan dua layar anyaman dan bendera di puncak tiang' },
      partMotion: [{ part: 'part-sail-front', preset: 'sway', amplitude: 4, speed: 0.5 }, { part: 'part-flag', preset: 'wave', amplitude: 6, speed: 1 }],
    });
    return scene;
  };

  it('permintaan gambar diselesaikan: SVG jadi aset proyek, source → assetId, aset tercatat di doc.assets, usage illustrate dicatat', async () => {
    const s = setup({ illustration: true, scene: (_r, index) => ({ data: index === 0 ? requestScene(0) : animateResponses()[index] }) });
    await s.service.generateScenes({ ...gen, storyboardIds: ['sb1'] });
    await s.service.whenIdle();
    expect(s.rec.of('error')).toEqual([]);
    expect(s.fake.illustrationCalls()).toBe(1);
    expect(s.registered).toHaveLength(1);
    const scene = s.store.doc.scenes[0]!;
    const ship = scene.elements.find((e) => e.id === 'kapal') as unknown as { source: unknown };
    expect(ship.source).toEqual({ assetId: 'aset1' });
    expect(s.store.doc.assets.map((a) => a.id)).toEqual(['aset1']);
    expect(validateDocument(s.store.doc).ok).toBe(true);
    expect(s.usage.map((u) => u.task).sort()).toEqual(['animate', 'illustrate']);
    expect((s.rec.of('delta')[0]!.data as { payload: { illustrations: unknown } }).payload.illustrations).toEqual({ drawn: 1, cached: 0, fallbacks: 0, failures: 0 });
  });

  it('prop yang sama diminta di adegan lain: dari cache, API tidak dipanggil lagi, aset tidak digandakan di doc.assets', async () => {
    const s = setup({ illustration: true, scene: (_r, index) => ({ data: index <= 1 ? requestScene(index) : animateResponses()[index] }) });
    await s.service.generateScenes({ ...gen, storyboardIds: ['sb1', 'sb2'] });
    await s.service.whenIdle();
    expect(s.fake.illustrationCalls()).toBe(1);
    expect(s.store.doc.scenes).toHaveLength(2);
    expect(s.store.doc.assets).toHaveLength(1);
  });

  it('gagal menyimpan aset → adegan tetap tersimpan dengan permintaan utuh + peringatan di validation.warnings', async () => {
    const s = setup({ illustration: true, registerFails: true, scene: (_r, index) => ({ data: index === 0 ? requestScene(0) : animateResponses()[index] }) });
    await s.service.generateScenes({ ...gen, storyboardIds: ['sb1'] });
    await s.service.whenIdle();
    const scene = s.store.doc.scenes[0]!;
    expect((scene.elements.find((e) => e.id === 'kapal') as unknown as { source: unknown }).source).toHaveProperty('request');
    expect(scene.validation?.warnings.join(' ')).toMatch(/gagal disimpan/);
    expect(s.store.doc.assets).toEqual([]);
    expect(s.store.doc.storyboard[0]!.status).toBe('ready');
  });

  it('tanpa dependensi illustration, permintaan dibiarkan (perilaku lama)', async () => {
    const s = setup({ scene: (_r, index) => ({ data: index === 0 ? requestScene(0) : animateResponses()[index] }) });
    await s.service.generateScenes({ ...gen, storyboardIds: ['sb1'] });
    await s.service.whenIdle();
    expect(s.fake.illustrationCalls()).toBe(0);
    expect((s.store.doc.scenes[0]!.elements.find((e) => e.id === 'kapal') as unknown as { source: unknown }).source).toHaveProperty('request');
  });
});

describe('Pustaka Saya di pipeline (AC T-153)', () => {
  const shipProject = () => {
    const p = makeProject({ withStoryboard: true });
    p.storyboard[0]!.visualIntent = 'a big sailing ship crossing the sea at night';
    return p;
  };
  const withUserRef = (index: number, libraryId = USER_ITEM.id) => {
    const scene = structuredClone(animateResponses()[index]) as unknown as { elements: unknown[] };
    scene.elements.push({ id: 'kapal', type: 'illustration', name: 'kapal', from: 10, transform: { x: 0, y: 0, width: 400, height: 300 }, source: { libraryId } });
    return scene;
  };

  it('prop tersimpan muncul sebagai kandidat di proyek lain; yang dipilih model disalin jadi aset proyek (tanpa biaya token)', async () => {
    const s = setup({ project: shipProject(), userLibrary: true, scene: (_r, index) => ({ data: index === 0 ? withUserRef(0) : animateResponses()[index] }) });
    await s.service.generateScenes({ ...gen, storyboardIds: ['sb1'] });
    await s.service.whenIdle();
    expect(s.rec.of('error')).toEqual([]);
    // Kandidat dikirim ke model memakai ID persis + bagian yang bisa digerakkan.
    expect(userText(s.fake.calls[0]!)).toContain(`${USER_ITEM.id} (prop): ${USER_ITEM.description} [parts: sail-front]`);
    const ship = s.store.doc.scenes[0]!.elements.find((e) => e.id === 'kapal') as unknown as { source: unknown };
    expect(ship.source).toEqual({ assetId: 'asetuser' });
    expect(s.store.doc.assets.map((a) => a.id)).toEqual(['asetuser']);
    expect(s.fake.illustrationCalls()).toBe(0);
    expect(s.usage.map((u) => u.task)).toEqual(['animate']);
    expect(validateDocument(s.store.doc).ok).toBe(true);
  });

  it('adegan lain yang tidak relevan tidak memuat kandidat itu', async () => {
    const s = setup({ project: shipProject(), userLibrary: true });
    await s.service.generateScenes({ ...gen, storyboardIds: ['sb2'] });
    await s.service.whenIdle();
    expect(userText(s.fake.calls[0]!)).not.toContain(USER_ITEM.id);
  });

  it('id Pustaka Saya yang sudah dihapus → dibiarkan + peringatan, adegan tetap tersimpan', async () => {
    const s = setup({ project: shipProject(), userLibrary: true, scene: (_r, index) => ({ data: index === 0 ? withUserRef(0, 'user/hilang-00000000') : animateResponses()[index] }) });
    await s.service.generateScenes({ ...gen, storyboardIds: ['sb1'] });
    await s.service.whenIdle();
    const scene = s.store.doc.scenes[0]!;
    expect((scene.elements.find((e) => e.id === 'kapal') as unknown as { source: unknown }).source).toEqual({ libraryId: 'user/hilang-00000000' });
    expect(scene.validation?.warnings.join(' ')).toMatch(/tidak ditemukan/);
    expect(s.store.doc.storyboard[0]!.status).toBe('ready');
  });
});

describe('pembatalan & job bersamaan', () => {
  it('ai:cancel menghentikan permintaan berjalan dan tidak mengirim sisanya; storyboard tidak berubah', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const s = setup({
      scene: async (req, index, call) => {
        if (call === 0) return { data: animateResponses()[index] };
        await gate; // adegan paralel menggantung sampai dibatalkan
        throw new AIError('CANCELLED', 'dibatalkan');
      },
    });
    const { jobId } = await s.service.generateScenes({ ...gen, storyboardIds: ['sb1', 'sb2', 'sb3', 'sb4'] });
    await new Promise((r) => setTimeout(r, 30));
    s.service.cancel(jobId);
    release();
    await s.service.whenIdle();
    const done = s.rec.of('done')[0]!.data as { ready: number; cancelled: number };
    expect(done.cancelled).toBe(3);
    expect(done.ready).toBe(1);
    expect(s.store.doc.scenes.map((x) => x.storyboardId)).toEqual(['sb1']);
    expect(s.store.doc.storyboard.map((x) => x.status)).toEqual(['ready', 'approved', 'approved', 'approved', 'approved', 'approved']);
  });

  it('cancel pada job yang tak dikenal/sudah selesai tidak melempar', async () => {
    const { service } = setup();
    expect(() => service.cancel('tidak-ada')).not.toThrow();
  });

  it('dua job pada proyek yang sama ditolak (busy); setelah selesai boleh lagi', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const s = setup({ scene: async (_r, index) => { await gate; return { data: animateResponses()[index] }; } });
    await s.service.generateScenes({ ...gen, storyboardIds: ['sb1'] });
    await expect(s.service.generateScenes(gen)).rejects.toMatchObject({ userMessage: 'error.ai.busy' });
    await expect(s.service.plan({ ...plan, replace: true })).rejects.toMatchObject({ userMessage: 'error.ai.busy' });
    release();
    await s.service.whenIdle();
    await expect(s.service.generateScenes({ ...gen, storyboardIds: ['sb2'] })).resolves.toHaveProperty('jobId');
    await s.service.whenIdle();
  });
});

describe('toAppError', () => {
  it('memetakan AIError ke kode aplikasi + kunci i18n; tanpa detail pesan penyedia', () => {
    expect(toAppError(new AIError('RATE_LIMITED', 'sk-ant-rahasia', { retryable: true }))).toEqual({ code: 'RATE_LIMITED', userMessage: 'error.ai.rateLimited', retryable: true });
    expect(toAppError(new AIError('AUTH_INVALID', 'x'))).toMatchObject({ code: 'AUTH_INVALID', userMessage: 'error.ai.authInvalid' });
    expect(toAppError(new AIError('INVALID_OUTPUT', 'x'))).toMatchObject({ code: 'UNKNOWN', userMessage: 'error.ai.invalidOutput' });
    expect(toAppError(new AIError('CANCELLED', 'x'))).toMatchObject({ code: 'CANCELLED' });
  });
  it('AppError diteruskan apa adanya; error liar menjadi UNKNOWN tanpa bocor pesan', () => {
    const e = new AppError('NOT_FOUND', 'error.x', false);
    expect(toAppError(e)).toEqual(e.toData());
    const wild: AppErrorData = toAppError(new Error('token sk-abc'));
    expect(wild).toEqual({ code: 'UNKNOWN', userMessage: 'error.ai.unknown', retryable: false });
  });
});

describe('upsertScene', () => {
  const sc = (storyboardId: string, id = storyboardId): SceneData => ({ id, storyboardId }) as unknown as SceneData;
  it('mengganti di tempat bila ada, menyisip menurut urutan storyboard bila baru', () => {
    const doc = makeProject({ withStoryboard: true });
    doc.scenes = [sc('sb1'), sc('sb4')];
    upsertScene(doc, sc('sb2'));
    upsertScene(doc, sc('sb6'));
    upsertScene(doc, sc('sb4', 'baru'));
    expect(doc.scenes.map((s) => s.id)).toEqual(['sb1', 'sb2', 'baru', 'sb6']);
  });
});

describe('ai:chatEdit', () => {
  const edit = { projectId: PROJECT_ID, message: 'perbesar judul', focus: { sceneId: 's1', elementId: 'judul' }, history: [], uiLanguage: 'id', quality: 'balanced' as const };
  const good = { reply: 'Judul saya perbesar.', patch: [{ op: 'replace', path: '/scenes/@s1/elements/@judul/style/size', valueJson: '140' }], scope: 'element' };

  function projectWithScene(): ProjectDocumentData {
    const d = makeProject({ withStoryboard: true });
    const sb = d.storyboard[0]!;
    d.scenes = [
      {
        id: 's1', storyboardId: sb.id, name: 'Pembuka', recipe: 'object-spotlight', durationInFrames: 150, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [],
        elements: [{ id: 'judul', name: 'Judul', type: 'text', from: 0, transform: { x: 0, y: 0 }, text: 'Halo', style: { font: '$display', size: 110, weight: 800, color: '$ink', align: 'center' } }],
      } as unknown as SceneData,
    ];
    return d;
  }

  function editSetup(answer: unknown, over: { project?: ProjectDocumentData; pro?: boolean } = {}) {
    const store = new Store(over.project ?? projectWithScene());
    const rec = recorder();
    const usage: UsageRow[] = [];
    const calls: StructuredRequest<unknown>[] = [];
    const provider = {
      id: 'anthropic',
      async *streamStructured(req: StructuredRequest<unknown>): AsyncGenerator<StreamChunk> {
        calls.push(req);
        const text = JSON.stringify(answer);
        for (let i = 0; i < text.length; i += 9) yield { type: 'text', text: text.slice(i, i + 9) };
        yield { type: 'done', usage: { input: 900, output: 60, cacheRead: 700 }, stopReason: 'end_turn' };
      },
    } as unknown as LLMProvider;
    let n = 0;
    const service = createPipelineService({ projects: store, settings: () => Settings.parse({}), provider: async () => provider, recordUsage: (r) => usage.push(r), emit: rec.emit, newJobId: () => `job${++n}`, entitlements: () => ({ pro: over.pro === true }) });
    return { service, store, rec, usage, calls };
  }

  describe('elemen code (Pro)', () => {
    const withCode = (): ProjectDocumentData => {
      const d = projectWithScene();
      d.scenes[0]!.elements.push({ id: 'kode', name: 'Kode', type: 'code', from: 0, mode: 'svg', source: 'return "";', a11yLabel: 'x', props: [{ name: 'amp', value: 3 }], transform: { x: 0, y: 0, width: 10, height: 10 } } as never);
      return d;
    };
    const ask = { ...edit, focus: { sceneId: 's1', elementId: 'kode' } };

    it.each([
      ['props', [{ op: 'replace', path: '/scenes/@s1/elements/@kode/props/0/value', valueJson: '9' }]],
      ['source', [{ op: 'replace', path: '/scenes/@s1/elements/@kode/source', valueJson: '"return \\"<g/>\\";"' }]],
      ['mode', [{ op: 'replace', path: '/scenes/@s1/elements/@kode/mode', valueJson: '"canvas"' }]],
    ])('Gratis: mengubah %s elemen code yang sudah ada ditolak PRO_REQUIRED, dan token tetap tercatat', async (_what, patch) => {
      const s = editSetup({ reply: 'ok', patch, scope: 'element' }, { project: withCode() });
      await s.service.chatEdit(ask);
      await s.service.whenIdle();
      expect(s.rec.of('error')[0]!.data).toMatchObject({ code: 'PRO_REQUIRED', userMessage: 'error.ai.codeScenePro' });
      expect(s.usage.map((u) => u.task)).toEqual(['edit']);
    });

    it('Gratis: mengubah elemen LAIN di proyek berisi code tetap diterima', async () => {
      const s = editSetup(good, { project: withCode() });
      await s.service.chatEdit(edit);
      await s.service.whenIdle();
      expect(s.rec.of('error')).toEqual([]);
      expect(s.rec.of('done')).toHaveLength(1);
    });

    it('Pro: mengubah props elemen code diterima', async () => {
      const s = editSetup({ reply: 'ok', patch: [{ op: 'replace', path: '/scenes/@s1/elements/@kode/props/0/value', valueJson: '9' }], scope: 'element' }, { project: withCode(), pro: true });
      await s.service.chatEdit(ask);
      await s.service.whenIdle();
      expect(s.rec.of('error')).toEqual([]);
    });
  });

  it('balasan mengalir lewat job:delta, hasil + patch lewat job:done; proyek TIDAK disimpan atau diubah', async () => {
    const s = editSetup(good);
    const before = structuredClone(s.store.doc);
    const { jobId } = await s.service.chatEdit(edit);
    await s.service.whenIdle();
    expect(jobId).toBe('job1');
    expect(s.rec.of('error')).toEqual([]);
    const deltas = s.rec.of('delta').map((e) => (e.data as { kind: string; payload: { text: string } }));
    expect(deltas.length).toBeGreaterThan(1);
    expect(deltas.every((d) => d.kind === 'reply')).toBe(true);
    expect(deltas.at(-1)!.payload.text).toBe('Judul saya perbesar.');
    expect(s.rec.of('done')[0]!.data).toEqual({ kind: 'edit', reply: 'Judul saya perbesar.', scope: 'element', patch: [{ op: 'replace', path: '/scenes/@s1/elements/@judul/style/size', value: 140 }], repaired: false });
    expect(s.store.saves).toBe(0);
    expect(s.store.doc).toEqual(before);
    expect(s.usage.map((u) => [u.task, u.model, u.cachedTokens])).toEqual([['edit', 'claude-sonnet-5-5', 700]]);
  });

  it('konteks terfokus dan riwayat dikirim ke model', async () => {
    const s = editSetup(good);
    await s.service.chatEdit({ ...edit, history: [{ role: 'user', text: 'halo' }, { role: 'assistant', text: 'hai!' }] });
    await s.service.whenIdle();
    const msgs = s.calls[0]!.messages;
    expect(msgs.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(msgs.at(-1)!.content as string).toContain('Selection: scene s1, element judul');
  });

  it('needsRegenerate diteruskan tanpa patch', async () => {
    const s = editSetup({ reply: 'Perlu desain ulang.', patch: [], scope: 'scene', needsRegenerate: { sceneIds: ['s1'], reason: 'Tema berbeda total' } });
    await s.service.chatEdit(edit);
    await s.service.whenIdle();
    expect(s.rec.of('done')[0]!.data).toMatchObject({ patch: [], needsRegenerate: { sceneIds: ['s1'], reason: 'Tema berbeda total' } });
  });

  it('patch tak valid dua kali → job:error INVALID_OUTPUT (pesan generik) dan proyek utuh', async () => {
    const s = editSetup({ ...good, patch: [{ op: 'replace', path: '/scenes/@s1/elements/@hilang/style/size', valueJson: '1' }] });
    const before = structuredClone(s.store.doc);
    await s.service.chatEdit(edit);
    await s.service.whenIdle();
    expect(s.rec.of('done')).toEqual([]);
    expect(s.rec.of('error')).toHaveLength(1);
    expect(s.store.doc).toEqual(before);
  });

  it('proyek tanpa adegan ditolak langsung; satu job per proyek', async () => {
    const empty = editSetup(good, { project: makeProject() });
    await expect(empty.service.chatEdit(edit)).rejects.toMatchObject({ code: 'VALIDATION', userMessage: 'error.ai.noScenes' });
    const s = editSetup(good);
    await s.service.chatEdit(edit);
    await expect(s.service.chatEdit(edit)).rejects.toMatchObject({ userMessage: 'error.ai.busy' });
    await s.service.whenIdle();
  });
});

describe('Stage CRITIC di pipeline', () => {
  it('mode fast mengevaluasi adegan pembuka, menerapkan patch ke disk, dan mencatat usage critic', async () => {
    const s = setup({
      renderFrames: true,
      critic: (req: StructuredRequest<unknown>) => {
        const content = req.messages[0]?.content;
        const firstText = Array.isArray(content) ? content.find((p): p is { type: 'text'; text: string } => p.type === 'text')?.text ?? '' : '';
        const sceneId = /Evaluate scene "([^"]+)"/.exec(firstText)?.[1] ?? '';
        return {
          scores: { composition: 3, depth: 2, readability: 3, themeFit: 4, polish: 2 },
          reasons: { composition: 'ok', depth: 'kurang', readability: 'kecil', themeFit: 'ok', polish: 'kosong' },
          verdict: 'improve',
          issues: ['tambah partikel'],
          patch: [{ op: 'add', path: `/scenes/@${sceneId}/ambient/-`, valueJson: JSON.stringify({ preset: 'particles-stars', intensity: 0.45 }) }],
        };
      },
    });
    await s.service.generateScenes({ projectId: PROJECT_ID, storyboardIds: ['sb1', 'sb2'], quality: 'balanced' });
    await s.service.whenIdle();
    const done = s.rec.of('done')[0]!.data as { critic?: { reviewed: number; patched: number; reverted: number } };
    expect(done.critic).toEqual({ reviewed: 1, patched: 1, reverted: 0 });
    expect(s.usage.some((u) => u.task === 'critic')).toBe(true);
    expect(s.store.doc.scenes[0]!.ambient.some((a) => a.preset === 'particles-stars')).toBe(true);
  });

  it('criticMode off menonaktifkan pemanggilan CRITIC', async () => {
    const s = setup({ renderFrames: true, criticMode: 'off' });
    await s.service.generateScenes({ projectId: PROJECT_ID, storyboardIds: ['sb1'], quality: 'balanced' });
    await s.service.whenIdle();
    const done = s.rec.of('done')[0]!.data as { critic?: unknown };
    expect(done.critic).toBeUndefined();
    expect(s.usage.some((u) => u.task === 'critic')).toBe(false);
  });
});
