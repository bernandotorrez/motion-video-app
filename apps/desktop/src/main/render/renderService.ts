import { mkdir, rm, stat } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { AppError, type AppErrorData, type RenderEstimateData, type SettingsData } from '@gerak/ipc-contract';
import { newId, type ProjectDocumentData } from '@gerak/scene-spec';
import { ffmpegMissing, runTool, spawnEncoder, type FfmpegPaths } from './ffmpeg';
import { inspectWorkDir, runRenderJob, type RenderJobDeps, type RenderWindowLike } from './renderJob';
import { estimateRender, type RenderPreset } from './renderPlan';

export interface RenderEmitter {
  progress(jobId: string, stage: string, pct: number, message?: string): void;
  delta(jobId: string, kind: string, payload: unknown): void;
  done(jobId: string, result: unknown): void;
  error(jobId: string, error: AppErrorData): void;
}

export interface RenderServiceDeps {
  projects: { open(id: string): Promise<ProjectDocumentData>; folderOf(id: string): Promise<string> };
  settings: () => SettingsData;
  /** Biner ffmpeg/ffprobe; `undefined` → `FFMPEG_MISSING`. */
  ffmpeg: () => FfmpegPaths | undefined;
  createWindow(size: { width: number; height: number }): Promise<RenderWindowLike>;
  emit: RenderEmitter;
  /** Dialog simpan OS; `undefined` = dibatalkan. */
  chooseSavePath?: (defaultPath: string) => Promise<string | undefined>;
  /** Membuka berkas / menampilkannya di folder (shell OS). */
  openPath?: (path: string) => Promise<void>;
  revealPath?: (path: string) => void;
  /** Notifikasi OS saat ekspor selesai atau gagal dan jendela tidak sedang fokus. */
  notify?: (event: { kind: 'done' | 'error'; title: string; fileName?: string }) => void;
  newJobId?: () => string;
  now?: () => Date;
  log?: { warn(...a: unknown[]): void };
}

export interface StartRequest {
  projectId: string;
  preset?: RenderPreset | undefined;
  outputToken?: string | undefined;
  resume?: boolean | undefined;
}

export interface RenderService {
  start(req: StartRequest): Promise<{ jobId: string }>;
  estimate(req: { projectId: string; preset?: RenderPreset | undefined }): Promise<RenderEstimateData>;
  pickOutput(req: { projectId: string; preset?: RenderPreset | undefined }): Promise<{ token: string; fileName: string; folder: string } | null>;
  openFile(req: { path: string; action: 'open' | 'reveal' }): Promise<void>;
  cancel(jobId: string): void;
  /** Menunggu semua ekspor selesai (tes). */
  whenIdle(): Promise<void>;
}

const slug = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .toLowerCase() || 'video';

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z').replace('T', '-');

/** Error ekspor → `AppErrorData`. Pesan proses (path, stderr ffmpeg) hanya masuk `detail` untuk log, bukan ke pengguna. */
export function toRenderError(e: unknown): AppErrorData {
  if (e instanceof AppError) return e.toData();
  return new AppError('RENDER_FAILED', 'error.render.failed', true, e instanceof Error ? e.message.slice(0, 300) : undefined).toData();
}

/**
 * Layanan ekspor MP4 (T-088/T-089): satu ekspor per proyek, dijalankan sebagai job (`job:progress`, `job:delta` kind
 * `render`, `job:done`). Hasil ditulis ke `renders/` proyek; folder kerja `renders/.work-<job>` dibersihkan saat selesai/batal
 * dan ditinggalkan bila gagal (resume, T-093).
 */
export function createRenderService(deps: RenderServiceDeps): RenderService {
  const newJobId = deps.newJobId ?? (() => newId(12));
  const now = deps.now ?? (() => new Date());
  const jobs = new Map<string, { controller: AbortController; projectId: string; done: Promise<void> }>();
  /** Lokasi simpan yang dipilih pengguna lewat dialog OS (token → path). Renderer tak pernah menentukan path tulis sendiri. */
  const picked = new Map<string, string>();
  /** Hasil ekspor sesi ini: hanya ini yang boleh dibuka/ditampilkan lewat `openFile`. */
  const results = new Set<string>();
  const workDirOf = (folder: string, preset: RenderPreset) => join(folder, 'renders', `.work-${preset}`);

  async function estimate(req: { projectId: string; preset?: RenderPreset | undefined }): Promise<RenderEstimateData> {
    const doc = await deps.projects.open(req.projectId);
    const settings = deps.settings();
    const preset = req.preset ?? settings.render.defaultPreset;
    const e = estimateRender(doc, preset, settings.render.workers);
    const folder = await deps.projects.folderOf(req.projectId);
    const resumable = await inspectWorkDir(workDirOf(folder, preset), doc, preset);
    return { preset, ...e, ...(resumable ? { resumable } : {}) };
  }

  async function pickOutput(req: { projectId: string; preset?: RenderPreset | undefined }) {
    if (!deps.chooseSavePath) return null;
    const doc = await deps.projects.open(req.projectId);
    const settings = deps.settings();
    const preset = req.preset ?? settings.render.defaultPreset;
    const folder = settings.render.outputDir || join(await deps.projects.folderOf(req.projectId), 'renders');
    const chosen = await deps.chooseSavePath(join(folder, `${slug(doc.meta.title)}-${preset}.mp4`));
    if (!chosen) return null;
    const path = extname(chosen).toLowerCase() === '.mp4' ? chosen : `${chosen}.mp4`;
    const token = newId(16);
    picked.set(token, path);
    return { token, fileName: basename(path), folder: dirname(path) };
  }

  async function openFile(req: { path: string; action: 'open' | 'reveal' }): Promise<void> {
    if (!results.has(req.path)) throw new AppError('FORBIDDEN', 'error.ipc.forbidden');
    if (!(await stat(req.path).then(() => true, () => false))) throw new AppError('NOT_FOUND', 'error.render.fileMissing');
    if (req.action === 'open') await deps.openPath?.(req.path);
    else deps.revealPath?.(req.path);
  }

  async function start(req: StartRequest) {
    if ([...jobs.values()].some((j) => j.projectId === req.projectId)) throw new AppError('VALIDATION', 'error.render.busy');
    const tools = deps.ffmpeg();
    if (!tools) throw ffmpegMissing();
    const doc = await deps.projects.open(req.projectId);
    if (doc.scenes.length === 0) throw new AppError('RENDER_FAILED', 'error.render.empty');
    const folder = await deps.projects.folderOf(req.projectId);
    const settings = deps.settings();
    const preset = req.preset ?? settings.render.defaultPreset;
    const jobId = newJobId();
    const chosen = req.outputToken === undefined ? undefined : picked.get(req.outputToken);
    if (req.outputToken !== undefined && chosen === undefined) throw new AppError('VALIDATION', 'error.render.badLocation');
    const out = chosen ?? join(folder, 'renders', `${slug(doc.meta.title)}-${preset}-${stamp(now())}.mp4`);
    const workDir = workDirOf(folder, preset);
    // Folder tujuan bisa belum ada (dibuat lewat dialog simpan atau folder hasil bawaan); gagal membuatnya = galat jelas sebelum job.
    await mkdir(dirname(out), { recursive: true }).catch(() => {
      throw new AppError('RENDER_FAILED', 'error.render.cannotWrite', true);
    });
    // Ekspor baru (bukan lanjutan) tak boleh mewarisi sisa potongan lama.
    if (!req.resume) await rm(workDir, { recursive: true, force: true });
    const jobDeps: RenderJobDeps = {
      createWindow: deps.createWindow,
      spawnEncoder: (args) => spawnEncoder(tools.ffmpeg, args),
      runFfmpeg: async (args) => void (await runTool(tools.ffmpeg, args)),
    };
    const controller = new AbortController();
    const done = (async () => {
      try {
        deps.emit.progress(jobId, 'render', 0);
        const result = await runRenderJob(jobDeps, {
          doc,
          preset,
          workers: settings.render.workers,
          workDir,
          out,
          resume: req.resume === true,
          signal: controller.signal,
          onProgress: (p) => {
            deps.emit.progress(jobId, 'render', p.framesTotal === 0 ? 0 : Math.round((p.framesDone / p.framesTotal) * 100));
            deps.emit.delta(jobId, 'render', { framesDone: p.framesDone, framesTotal: p.framesTotal, chunksDone: p.chunksDone, chunksTotal: p.chunksTotal, ...(p.etaSeconds !== undefined ? { etaSeconds: p.etaSeconds } : {}) });
          },
        });
        results.add(result.out);
        deps.emit.done(jobId, { kind: 'render', path: result.out, frames: result.frames, elapsedMs: result.elapsedMs, resumed: result.resumed });
        deps.notify?.({ kind: 'done', title: doc.meta.title, fileName: basename(result.out) });
      } catch (e) {
        if (!(e instanceof AppError && e.code === 'CANCELLED')) deps.log?.warn('[render] ekspor gagal', e instanceof Error ? e.message.slice(0, 200) : 'error');
        deps.emit.error(jobId, toRenderError(e));
        if (!(e instanceof AppError && e.code === 'CANCELLED')) deps.notify?.({ kind: 'error', title: doc.meta.title });
      } finally {
        jobs.delete(jobId);
      }
    })();
    jobs.set(jobId, { controller, projectId: req.projectId, done });
    return { jobId };
  }

  return {
    start,
    estimate,
    pickOutput,
    openFile,
    cancel: (jobId) => jobs.get(jobId)?.controller.abort(),
    whenIdle: async () => {
      await Promise.all([...jobs.values()].map((j) => j.done));
    },
  };
}
