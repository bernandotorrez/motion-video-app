import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { docHasCodeElements, stripCodeElements } from './stripCode';
import { AppError, type AppErrorData, type ExportFormat, type RenderEstimateData, type SettingsData } from '@gerak/ipc-contract';
import { buildTimelineCaptions, exportCaptionsSrt, exportCaptionsVtt, newId, reframeDocumentForAspect, type ProjectDocumentData, type VideoAspect } from '@gerak/scene-spec';
import { detectHardwareEncoder, ffmpegMissing, gifPaletteArgs, gifRenderArgs, pngSequenceArgs, runTool, spawnEncoder, webmTranscodeArgs, type FfmpegPaths } from './ffmpeg';
import { acquireRenderLock } from './renderLock';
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
  /** Hak fitur Pro (dicek di main, ADR-008). Bawaan: tidak Pro. */
  entitlements?: () => { pro: boolean };
  /** Boleh menjalankan elemen code proyek ini (disetujui + pengaturan tidak off). Bawaan: tidak (gagal-tertutup). */
  codeRunnable?: (projectId: string) => Promise<boolean>;
}

export interface StartRequest {
  projectId: string;
  preset?: RenderPreset | undefined;
  format?: ExportFormat | undefined;
  aspect?: VideoAspect | undefined;
  aspects?: VideoAspect[] | undefined;
  hardwareAccel?: boolean | undefined;
  outputToken?: string | undefined;
  resume?: boolean | undefined;
  stripCode?: boolean | undefined;
}

export interface RenderService {
  start(req: StartRequest): Promise<{ jobId: string }>;
  estimate(req: { projectId: string; preset?: RenderPreset | undefined }): Promise<RenderEstimateData>;
  pickOutput(req: { projectId: string; preset?: RenderPreset | undefined }): Promise<{ token: string; fileName: string; folder: string } | null>;
  openFile(req: { path: string; action: 'open' | 'reveal' }): Promise<void>;
  exportCaptions(req: { projectId: string; format: 'srt' | 'vtt' }): Promise<{ path: string; content: string; count: number }>;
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
  // Render runtime melempar `CODE_SCENE_TIMEOUT: <elemen> (<fase>)` lewat executeJavaScript (pesan dibungkus Electron).
  if (e instanceof Error && e.message.includes('CODE_SCENE_TIMEOUT')) return new AppError('CODE_SCENE_TIMEOUT', 'error.render.codeSceneFailed', true, e.message.slice(0, 300)).toData();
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

  async function exportCaptions(req: { projectId: string; format: 'srt' | 'vtt' }) {
    const doc = await deps.projects.open(req.projectId);
    const folder = await deps.projects.folderOf(req.projectId);
    const rendersDir = join(folder, 'renders');
    await mkdir(rendersDir, { recursive: true });
    const count = buildTimelineCaptions(doc.audio, doc.captions, doc.scenes).length;
    const content = req.format === 'srt' ? exportCaptionsSrt(doc) : exportCaptionsVtt(doc);
    const outPath = join(rendersDir, `${slug(doc.meta.title)}.${req.format}`);
    await writeFile(outPath, content, 'utf8');
    results.add(outPath);
    return { path: outPath, content, count };
  }

  async function start(req: StartRequest) {
    if ([...jobs.values()].some((j) => j.projectId === req.projectId)) throw new AppError('VALIDATION', 'error.render.busy');
    const tools = deps.ffmpeg();
    if (!tools) throw ffmpegMissing();
    const opened = await deps.projects.open(req.projectId);
    if (opened.scenes.length === 0) throw new AppError('RENDER_FAILED', 'error.render.empty');
    const hasCode = docHasCodeElements(opened);
    if (hasCode && !req.stripCode) {
      if (!(await (deps.codeRunnable?.(req.projectId) ?? Promise.resolve(false)))) throw new AppError('FORBIDDEN', 'error.render.codeNotRunnable');
      if (!(deps.entitlements?.().pro ?? false)) throw new AppError('PRO_REQUIRED', 'error.render.codeScenePro');
    }
    const doc = hasCode && req.stripCode ? stripCodeElements(opened) : opened;
    const folder = await deps.projects.folderOf(req.projectId);
    const settings = deps.settings();
    const preset = req.preset ?? settings.render.defaultPreset;
    const format: ExportFormat = req.format ?? 'mp4';
    const aspectList: VideoAspect[] = req.aspects && req.aspects.length > 0 ? [...new Set(req.aspects)] : [req.aspect ?? doc.settings.aspect];
    const jobId = newJobId();
    const chosen = req.outputToken === undefined ? undefined : picked.get(req.outputToken);
    if (req.outputToken !== undefined && chosen === undefined) throw new AppError('VALIDATION', 'error.render.badLocation');
    const baseStem = `${slug(doc.meta.title)}-${preset}-${stamp(now())}`;
    const defaultRendersDir = chosen ? dirname(chosen) : join(folder, 'renders');
    await mkdir(defaultRendersDir, { recursive: true }).catch(() => {
      throw new AppError('RENDER_FAILED', 'error.render.cannotWrite', true);
    });
    // Studio dan mode MCP bisa membuka proyek yang sama; kunci di renders/ mencegah dua ekspor berbagi folder kerja.
    const rendersDir = join(folder, 'renders');
    await mkdir(rendersDir, { recursive: true }).catch(() => {
      throw new AppError('RENDER_FAILED', 'error.render.cannotWrite', true);
    });
    const lock = await acquireRenderLock(rendersDir, jobId);
    if (!lock) throw new AppError('VALIDATION', 'error.render.busy');
    const jobDeps: RenderJobDeps = {
      createWindow: deps.createWindow,
      spawnEncoder: (args) => spawnEncoder(tools.ffmpeg, args),
      runFfmpeg: async (args) => void (await runTool(tools.ffmpeg, args)),
    };
    const controller = new AbortController();
    const done = (async () => {
      try {
        deps.emit.progress(jobId, 'render', 0);
        const hardware = req.hardwareAccel ? await detectHardwareEncoder(tools.ffmpeg, process.platform) : undefined;
        let primaryOut = '';
        let totalRenderedFrames = 0;
        let totalElapsedMs = 0;
        let totalResumed = 0;

        for (let idx = 0; idx < aspectList.length; idx += 1) {
          const targetAspect = aspectList[idx]!;
          const targetDoc = targetAspect === doc.settings.aspect ? doc : reframeDocumentForAspect(doc, targetAspect);
          const aspectTag = aspectList.length > 1 ? `-${targetAspect.replace(':', 'x')}` : '';
          const workDir = aspectList.length > 1 ? join(workDirOf(folder, preset), targetAspect.replace(':', 'x')) : workDirOf(folder, preset);
          if (!req.resume) await rm(workDir, { recursive: true, force: true });

          const chosenBase = chosen && aspectList.length === 1 ? chosen.slice(0, chosen.length - extname(chosen).length) : join(defaultRendersDir, `${baseStem}${aspectTag}`);
          const mp4Out = format === 'mp4' ? (chosen && aspectList.length === 1 ? chosen : `${chosenBase}.mp4`) : join(workDir, 'intermediate.mp4');
          const finalOut = format === 'mp4' ? mp4Out : format === 'png-sequence' ? `${chosenBase}-png` : `${chosenBase}.${format}`;

          const result = await runRenderJob(jobDeps, {
            doc: targetDoc,
            preset,
            workers: settings.render.workers,
            workDir,
            projectDir: folder,
            out: mp4Out,
            resume: req.resume === true,
            hardware,
            signal: controller.signal,
            onProgress: (p) => {
              const aspectFrac = p.framesTotal === 0 ? 0 : p.framesDone / p.framesTotal;
              const pct = Math.round(((idx + aspectFrac) / aspectList.length) * 100);
              deps.emit.progress(jobId, 'render', pct);
              deps.emit.delta(jobId, 'render', { framesDone: p.framesDone, framesTotal: p.framesTotal, chunksDone: p.chunksDone, chunksTotal: p.chunksTotal, ...(p.etaSeconds !== undefined ? { etaSeconds: p.etaSeconds } : {}) });
            },
          });

          if (format === 'webm') {
            const hasAudio =
              targetDoc.audio.voiceover.length > 0 || targetDoc.audio.music !== undefined || targetDoc.audio.sfx.length > 0;
            await runTool(tools.ffmpeg, webmTranscodeArgs(mp4Out, finalOut, hasAudio));
            await rm(mp4Out, { force: true });
          } else if (format === 'gif') {
            const palettePath = join(workDir, `palette-${idx}.png`);
            await mkdir(workDir, { recursive: true });
            await runTool(tools.ffmpeg, gifPaletteArgs(mp4Out, palettePath));
            await runTool(tools.ffmpeg, gifRenderArgs(mp4Out, palettePath, finalOut));
            await rm(mp4Out, { force: true });
          } else if (format === 'png-sequence') {
            await mkdir(finalOut, { recursive: true });
            await runTool(tools.ffmpeg, pngSequenceArgs(mp4Out, join(finalOut, 'frame-%04d.png')));
            await rm(mp4Out, { force: true });
          }

          if (idx === 0) primaryOut = finalOut;
          results.add(finalOut);
          totalRenderedFrames += result.frames;
          totalElapsedMs += result.elapsedMs;
          totalResumed += result.resumed;
        }

        deps.emit.done(jobId, { kind: 'render', path: primaryOut, frames: totalRenderedFrames, elapsedMs: totalElapsedMs, resumed: totalResumed });
        deps.notify?.({ kind: 'done', title: doc.meta.title, fileName: basename(primaryOut) });
      } catch (e) {
        if (!(e instanceof AppError && e.code === 'CANCELLED')) deps.log?.warn('[render] ekspor gagal', e instanceof Error ? e.message.slice(0, 200) : 'error');
        deps.emit.error(jobId, toRenderError(e));
        if (!(e instanceof AppError && e.code === 'CANCELLED')) deps.notify?.({ kind: 'error', title: doc.meta.title });
      } finally {
        jobs.delete(jobId);
        await lock.release();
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
    exportCaptions,
    cancel: (jobId) => jobs.get(jobId)?.controller.abort(),
    whenIdle: async () => {
      await Promise.all([...jobs.values()].map((j) => j.done));
    },
  };
}
