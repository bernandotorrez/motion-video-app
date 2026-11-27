import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Settings, type AppErrorData } from '@gerak/ipc-contract';
import { createEmptyProject, type ProjectDocumentData } from '@gerak/scene-spec';
import { probeVideo, resolveFfmpeg } from './ffmpeg';
import { createRenderService, type RenderEmitter, type RenderServiceDeps } from './renderService';
import type { RenderWindowLike } from './renderJob';

const tools = resolveFfmpeg({ env: process.env, packaged: false, resourcesPath: '', platform: process.platform });
let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'gerak-rsvc-'));
});
afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

const W = 64;
const H = 48;
function makeDoc(frames = 40): ProjectDocumentData {
  const d = createEmptyProject({ title: 'Video Uji!', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.settings.width = W;
  d.settings.height = H;
  d.scenes = [{ id: 's1', storyboardId: 'sb1', name: 'A', recipe: 'object-spotlight', durationInFrames: frames, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [], elements: [] }];
  return d;
}

interface Ev {
  kind: 'progress' | 'delta' | 'done' | 'error';
  jobId: string;
  data: unknown;
}

function setup(over: { failAtFrame?: number; chooseSavePath?: RenderServiceDeps['chooseSavePath']; ffmpeg?: boolean; frames?: number; withCode?: boolean; pro?: boolean; codeRunnable?: boolean } = {}) {
  const folder = join(root, `proj-${Math.random().toString(36).slice(2, 8)}`);
  const events: Ev[] = [];
  const emit: RenderEmitter = {
    progress: (jobId, stage, pct) => events.push({ kind: 'progress', jobId, data: { stage, pct } }),
    delta: (jobId, kind, payload) => events.push({ kind: 'delta', jobId, data: { kind, payload } }),
    done: (jobId, result) => events.push({ kind: 'done', jobId, data: result }),
    error: (jobId, error) => events.push({ kind: 'error', jobId, data: error }),
  };
  const opened: string[] = [];
  const revealed: string[] = [];
  const notes: { kind: string; title: string; fileName?: string | undefined }[] = [];
  let failAt = over.failAtFrame;
  const doc = makeDoc(over.frames);
  if (over.withCode) doc.scenes[0]!.elements.push({ id: 'kode', name: 'Kode', type: 'code', from: 0, mode: 'svg', source: 'return "";', a11yLabel: 'x', transform: { x: 0, y: 0, width: 10, height: 10 } } as never);
  const loaded: ProjectDocumentData[] = [];
  let n = 0;
  const service = createRenderService({
    projects: { open: async () => structuredClone(doc), folderOf: async () => folder },
    settings: () => Settings.parse({ render: { workers: 1, outputDir: '' } }),
    ffmpeg: () => (over.ffmpeg === false ? undefined : tools),
    createWindow: async (size) => {
      let frame = 0;
      const w: RenderWindowLike = {
        load: async (d: ProjectDocumentData) => void loaded.push(d),
        seek: async (f) => {
          if (failAt !== undefined && f === failAt) throw new Error('jendela jatuh');
          frame = f;
        },
        capture: async () => ({ bitmap: Buffer.alloc(size.width * size.height * 4, frame % 256) }),
        dispose: () => undefined,
      };
      return w;
    },
    emit,
    entitlements: () => ({ pro: over.pro === true }),
    codeRunnable: async () => over.codeRunnable !== false,
    ...(over.chooseSavePath ? { chooseSavePath: over.chooseSavePath } : {}),
    openPath: async (p) => void opened.push(p),
    revealPath: (p) => void revealed.push(p),
    notify: (e) => void notes.push(e),
    newJobId: () => `job${++n}`,
    now: () => new Date('2026-11-22T10:20:30Z'),
  });
  return { service, events, opened, revealed, notes, folder, doc, loaded, clearFailure: () => (failAt = undefined) };
}
const of = (events: Ev[], kind: Ev['kind']) => events.filter((e) => e.kind === kind);

describe.skipIf(!tools)('renderService', () => {
  it('ekspor ke renders/ proyek dengan nama dari judul + preset + waktu; hasil, kemajuan, notifikasi', async () => {
    const s = setup();
    const { jobId } = await s.service.start({ projectId: 'p1', preset: 'draft' });
    await s.service.whenIdle();
    expect(jobId).toBe('job1');
    const done = of(s.events, 'done')[0]!.data as { kind: string; path: string; frames: number; resumed: number };
    expect(done).toMatchObject({ kind: 'render', frames: 40, resumed: 0 });
    expect(done.path).toBe(join(s.folder, 'renders', 'video-uji-draft-20261122-102030Z.mp4'));
    expect(await probeVideo(tools!.ffprobe, done.path)).toMatchObject({ codec: 'h264', frames: 40 });
    expect(of(s.events, 'delta').length).toBeGreaterThan(0);
    expect(s.notes).toEqual([{ kind: 'done', title: 'Video Uji!', fileName: 'video-uji-draft-20261122-102030Z.mp4' }]);
  });

  it('lokasi pilihan pengguna lewat token: path ditentukan main (renderer tak mengirim path); .mp4 ditambahkan; token asing ditolak', async () => {
    const target = join(root, 'pilihan', 'Hasilku');
    const s = setup({ chooseSavePath: async () => target });
    const picked = await s.service.pickOutput({ projectId: 'p1', preset: 'draft' });
    expect(picked).toMatchObject({ fileName: 'Hasilku.mp4', folder: join(root, 'pilihan') });
    await s.service.start({ projectId: 'p1', preset: 'draft', outputToken: picked!.token });
    await s.service.whenIdle();
    expect((of(s.events, 'done')[0]!.data as { path: string }).path).toBe(`${target}.mp4`);
    expect((await stat(`${target}.mp4`)).size).toBeGreaterThan(0);
    await expect(s.service.start({ projectId: 'p1', outputToken: 'bukan-token' })).rejects.toMatchObject({ code: 'VALIDATION', userMessage: 'error.render.badLocation' });
  });

  it('dialog simpan dibatalkan → null; nama bawaan = folder renders proyek + judul + preset', async () => {
    let suggested = '';
    const s = setup({ chooseSavePath: async (d) => ((suggested = d), undefined) });
    expect(await s.service.pickOutput({ projectId: 'p1', preset: 'high' })).toBeNull();
    expect(suggested).toBe(join(s.folder, 'renders', 'video-uji-high.mp4'));
  });

  it('openFile hanya untuk hasil ekspor sesi ini; selain itu FORBIDDEN; berkas hilang → NOT_FOUND', async () => {
    const s = setup();
    await expect(s.service.openFile({ path: '/etc/passwd', action: 'open' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await s.service.start({ projectId: 'p1', preset: 'draft' });
    await s.service.whenIdle();
    const path = (of(s.events, 'done')[0]!.data as { path: string }).path;
    await s.service.openFile({ path, action: 'open' });
    await s.service.openFile({ path, action: 'reveal' });
    expect(s.opened).toEqual([path]);
    expect(s.revealed).toEqual([path]);
    await rm(path);
    await expect(s.service.openFile({ path, action: 'open' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('estimate: ukuran dan angka per preset; tanpa sisa ekspor → tanpa resumable', async () => {
    const s = setup({ frames: 90 });
    const e = await s.service.estimate({ projectId: 'p1', preset: 'standard' });
    expect(e).toMatchObject({ preset: 'standard', width: W, height: H, fps: 30, frames: 90, durationSec: 3 });
    expect(e.resumable).toBeUndefined();
  });

  it('AC (T-093): resume — potongan selesai dilewati (resumed > 0) dan MP4 akhir memuat semua frame', async () => {
    const s = setup({ failAtFrame: 160, frames: 300 }); // potongan: [0,150), [150,300) → gagal di potongan ke-2, potongan 0 selesai
    await s.service.start({ projectId: 'p1', preset: 'draft' });
    await s.service.whenIdle();
    expect(of(s.events, 'error')).toHaveLength(1);
    const e = await s.service.estimate({ projectId: 'p1', preset: 'draft' });
    expect(e.resumable).toEqual({ chunksDone: 1, chunksTotal: 2 });
    s.clearFailure();
    await s.service.start({ projectId: 'p1', preset: 'draft', resume: true });
    await s.service.whenIdle();
    const done = of(s.events, 'done')[0]!.data as { path: string; resumed: number; frames: number };
    expect(done).toMatchObject({ resumed: 1, frames: 300 });
    expect((await probeVideo(tools!.ffprobe, done.path)).frames).toBe(300);
    expect((await readdir(join(s.folder, 'renders'))).filter((f) => f.startsWith('.work-'))).toEqual([]);
  });

  it('ekspor baru TANPA resume membuang sisa potongan lama', async () => {
    const s = setup({ failAtFrame: 160, frames: 300 });
    await s.service.start({ projectId: 'p1', preset: 'draft' });
    await s.service.whenIdle();
    s.clearFailure();
    await s.service.start({ projectId: 'p1', preset: 'draft' }); // tanpa resume
    await s.service.whenIdle();
    expect((of(s.events, 'done')[0]!.data as { resumed: number }).resumed).toBe(0);
  });

  it('ffmpeg tak ada → FFMPEG_MISSING sebelum job dibuat; proyek kosong dan ekspor ganda ditolak', async () => {
    const none = setup({ ffmpeg: false });
    await expect(none.service.start({ projectId: 'p1' })).rejects.toMatchObject({ code: 'FFMPEG_MISSING', userMessage: 'error.render.ffmpegMissing' });
    expect(none.events).toEqual([]);
    const s = setup();
    const started = await s.service.start({ projectId: 'p1', preset: 'draft' });
    await expect(s.service.start({ projectId: 'p1', preset: 'draft' })).rejects.toMatchObject({ userMessage: 'error.render.busy' });
    s.service.cancel(started.jobId);
    await s.service.whenIdle();
    expect((of(s.events, 'error')[0]!.data as AppErrorData).code).toBe('CANCELLED');
    expect(s.notes).toEqual([]); // batal oleh pengguna: tanpa notifikasi
  });

  it('ekspor di proses lain (kunci hidup di renders/) → busy tanpa menyentuh folder kerja; kunci dilepas setelah selesai atau batal', async () => {
    const s = setup();
    await mkdir(join(s.folder, 'renders'), { recursive: true });
    await writeFile(join(s.folder, 'renders', '.render.lock'), JSON.stringify({ pid: process.ppid, jobId: 'proses-lain' }));
    await expect(s.service.start({ projectId: 'p1', preset: 'draft' })).rejects.toMatchObject({ userMessage: 'error.render.busy' });
    expect(s.events).toEqual([]);
    await rm(join(s.folder, 'renders', '.render.lock'));
    await s.service.start({ projectId: 'p1', preset: 'draft' });
    await s.service.whenIdle();
    expect(await stat(join(s.folder, 'renders', '.render.lock')).then(() => true, () => false)).toBe(false);
    const c = setup();
    const started = await c.service.start({ projectId: 'p1', preset: 'draft' });
    c.service.cancel(started.jobId);
    await c.service.whenIdle();
    expect(await stat(join(c.folder, 'renders', '.render.lock')).then(() => true, () => false)).toBe(false);
  });

  it('elemen code tanpa Pro → PRO_REQUIRED sebelum job dibuat; stripCode → ekspor tanpa elemen code; Pro → elemen dipertahankan', async () => {
    const free = setup({ withCode: true });
    await expect(free.service.start({ projectId: 'p1' })).rejects.toMatchObject({ code: 'PRO_REQUIRED', userMessage: 'error.render.codeScenePro' });
    const stripped = setup({ withCode: true });
    await stripped.service.start({ projectId: 'p1', stripCode: true });
    await stripped.service.whenIdle();
    expect(stripped.loaded.length).toBeGreaterThan(0);
    expect(stripped.loaded.every((d) => d.scenes[0]!.elements.every((e) => e.type !== 'code'))).toBe(true);
    const pro = setup({ withCode: true, pro: true });
    await pro.service.start({ projectId: 'p1' });
    await pro.service.whenIdle();
    expect(pro.loaded.some((d) => d.scenes[0]!.elements.some((e) => e.type === 'code'))).toBe(true);
  });

  it('galat runtime elemen code saat ekspor → CODE_SCENE_TIMEOUT dengan pesan i18n, bukan RENDER_FAILED umum', async () => {
    const { toRenderError } = await import('./renderService');
    expect(toRenderError(new Error('Error invoking remote method: CODE_SCENE_TIMEOUT: Gelombang (draw)'))).toMatchObject({ code: 'CODE_SCENE_TIMEOUT', userMessage: 'error.render.codeSceneFailed' });
  });

  it('elemen code pada proyek yang belum disetujui / dimatikan di pengaturan → ekspor ditolak (FORBIDDEN) kecuali stripCode; Pro tidak mengubahnya', async () => {
    const blocked = setup({ withCode: true, pro: true, codeRunnable: false });
    await expect(blocked.service.start({ projectId: 'p1' })).rejects.toMatchObject({ code: 'FORBIDDEN', userMessage: 'error.render.codeNotRunnable' });
    const stripped = setup({ withCode: true, pro: true, codeRunnable: false });
    await stripped.service.start({ projectId: 'p1', stripCode: true });
    await stripped.service.whenIdle();
    expect(stripped.loaded.every((d) => d.scenes[0]!.elements.every((e) => e.type !== 'code'))).toBe(true);
  });
});

