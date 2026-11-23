import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AppError } from '@gerak/ipc-contract';
import { totalFrames, type ProjectDocumentData } from '@gerak/scene-spec';
import { concatArgs, concatList, encodeArgs, type FfmpegProcess, type HardwareEncoder } from './ffmpeg';
import { buildAudioMixArgs, resolveAudioInputs } from './audioMix';
import { averageBgraBuffers, buildMotionBlurTimeline, subFrameSamples } from './motionBlur';
import { chunkFramesFor, etaSeconds, outputSize, planChunks, type Chunk, type RenderPreset } from './renderPlan';

/** Bagian jendela render yang dibutuhkan orkestrator (`createRenderWindow` di produksi, tiruan di uji). */
export interface RenderWindowLike {
  load(doc: ProjectDocumentData): Promise<void>;
  seek(frame: number): Promise<void>;
  capture(): Promise<{ bitmap: Buffer }>;
  dispose(): void;
}

export interface RenderJobDeps {
  createWindow(size: { width: number; height: number }): Promise<RenderWindowLike>;
  spawnEncoder(args: string[]): FfmpegProcess;
  /** Menjalankan ffmpeg sampai selesai (penyambungan potongan). */
  runFfmpeg(args: string[]): Promise<void>;
  now?: () => number;
}

export interface RenderProgress {
  framesDone: number;
  framesTotal: number;
  chunksDone: number;
  chunksTotal: number;
  /** Perkiraan sisa detik; `undefined` sebelum ada cukup data. */
  etaSeconds: number | undefined;
}

export interface RenderJobOptions {
  doc: ProjectDocumentData;
  preset: RenderPreset;
  /** Jumlah jendela/ffmpeg paralel (satu potongan per pekerja). */
  workers: number;
  /** Folder kerja (potongan, manifest). Dihapus saat selesai atau dibatalkan; ditinggalkan bila gagal agar bisa dilanjutkan. */
  workDir: string;
  /** Folder proyek untuk melacak berkas audio (voiceover, musik, SFX). */
  projectDir?: string | undefined;
  /** Berkas MP4 akhir; ditulis ke `<out>.part` lalu di-rename (tak pernah ada berkas setengah jadi di nama akhir). */
  out: string;
  signal?: AbortSignal | undefined;
  /** Lanjutkan dari manifest yang cocok (potongan selesai dilewati). */
  resume?: boolean | undefined;
  hardware?: HardwareEncoder | undefined;
  chunkFrames?: number | undefined;
  onProgress?: ((p: RenderProgress) => void) | undefined;
}

export interface RenderJobResult {
  out: string;
  frames: number;
  chunks: number;
  /** Potongan yang dilewati karena sudah selesai (resume). */
  resumed: number;
  elapsedMs: number;
}

interface Manifest {
  version: 1;
  signature: string;
  completed: number[];
}

const MANIFEST = 'manifest.json';
const chunkFile = (dir: string, i: number) => join(dir, `chunk-${String(i).padStart(4, '0')}.mp4`);

const exists = (path: string) => stat(path).then(() => true, () => false);

/** Sidik jari yang menentukan isi video: dokumen (adegan + pengaturan), ukuran, fps, preset. Berubah → potongan lama tak berlaku. */
export function jobSignature(doc: ProjectDocumentData, preset: RenderPreset, size: { width: number; height: number }): string {
  return createHash('sha256').update(JSON.stringify({ scenes: doc.scenes, settings: doc.settings, assets: doc.assets, preset, size })).digest('hex').slice(0, 32);
}

/** Ekspor terhenti yang bisa dilanjutkan: jumlah potongan selesai (berkasnya masih ada) untuk dokumen+preset ini; selain itu `undefined`. */
export async function inspectWorkDir(workDir: string, doc: ProjectDocumentData, preset: RenderPreset): Promise<{ chunksDone: number; chunksTotal: number } | undefined> {
  const frames = totalFrames(doc);
  if (frames === 0) return undefined;
  const size = outputSize(doc.settings, preset);
  const chunks = planChunks(frames, chunkFramesFor(doc.settings.fps));
  try {
    const m = JSON.parse(await readFile(join(workDir, MANIFEST), 'utf8')) as Manifest;
    if (m.version !== 1 || m.signature !== jobSignature(doc, preset, size)) return undefined;
    let done = 0;
    for (const i of m.completed) if (i < chunks.length && (await exists(chunkFile(workDir, i)))) done += 1;
    return done > 0 ? { chunksDone: done, chunksTotal: chunks.length } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Orkestrator render ekspor (docs/02 §7.2, T-088): membagi frame menjadi potongan ~5 dtk; tiap pekerja memegang satu jendela
 * offscreen dan memproses potongan satu per satu — `seek` → `capture` → tulis ke stdin ffmpeg miliknya (backpressure lewat
 * `write`), sehingga urutan frame dalam potongan terjaga tanpa penyangga pengurut. Potongan yang selesai dicatat di
 * `manifest.json` (atomik), lalu disambung tanpa encode ulang. Batal/gagal mematikan semua ffmpeg dan membersihkan berkas `.part`.
 *
 * Orkestrasi berjalan di proses main (ADR-012): capture perlu `BrowserWindow`, dan pipa ke ffmpeg hanya I/O asinkron.
 */
export async function runRenderJob(deps: RenderJobDeps, options: RenderJobOptions): Promise<RenderJobResult> {
  const now = deps.now ?? Date.now;
  const started = now();
  const { doc, preset, workDir, out } = options;
  const framesTotal = totalFrames(doc);
  if (framesTotal === 0) throw new AppError('RENDER_FAILED', 'error.render.empty');
  const { fps } = doc.settings;
  const size = outputSize(doc.settings, preset);
  const timeline = buildMotionBlurTimeline(doc);
  const chunks = planChunks(framesTotal, options.chunkFrames ?? chunkFramesFor(fps));
  const signature = jobSignature(doc, preset, size);

  await mkdir(workDir, { recursive: true });
  const completed = new Set<number>();
  if (options.resume) {
    try {
      const m = JSON.parse(await readFile(join(workDir, MANIFEST), 'utf8')) as Manifest;
      if (m.version === 1 && m.signature === signature) for (const i of m.completed) if (await exists(chunkFile(workDir, i))) completed.add(i);
    } catch {
      /* tak ada/rusak: mulai dari awal */
    }
  }
  const resumed = completed.size;
  // Berkas sisa yang bukan milik potongan selesai (mis. `.part` dari proses yang mati) dibuang.
  for (const c of chunks) if (!completed.has(c.index)) await rm(`${chunkFile(workDir, c.index)}.part`, { force: true });

  const pending = chunks.filter((c) => !completed.has(c.index));
  let framesDone = chunks.filter((c) => completed.has(c.index)).reduce((n, c) => n + (c.end - c.start), 0);
  const baseFrames = framesDone;
  let next = 0;

  const internal = new AbortController();
  const aborted = () => options.signal?.aborted === true || internal.signal.aborted;
  const onExternalAbort = () => internal.abort();
  options.signal?.addEventListener('abort', onExternalAbort);
  const encoders = new Set<FfmpegProcess>();
  const windows = new Set<RenderWindowLike>();

  let manifestChain: Promise<void> = Promise.resolve();
  const saveManifest = () => {
    manifestChain = manifestChain.then(async () => {
      const body: Manifest = { version: 1, signature, completed: [...completed].sort((a, b) => a - b) };
      await writeFile(join(workDir, `${MANIFEST}.tmp`), JSON.stringify(body));
      await rename(join(workDir, `${MANIFEST}.tmp`), join(workDir, MANIFEST));
    });
    return manifestChain;
  };

  const report = () => {
    options.onProgress?.({
      framesDone,
      framesTotal,
      chunksDone: completed.size,
      chunksTotal: chunks.length,
      etaSeconds: etaSeconds(framesDone - baseFrames, framesTotal - baseFrames, now() - started),
    });
  };

  async function encodeChunkWith(win: RenderWindowLike, chunk: Chunk, hardware: HardwareEncoder | undefined): Promise<void> {
    const part = `${chunkFile(workDir, chunk.index)}.part`;
    const enc = deps.spawnEncoder(encodeArgs({ width: size.width, height: size.height, fps, preset, out: part, hardware }));
    encoders.add(enc);
    try {
      for (let f = chunk.start; f < chunk.end; f += 1) {
        if (aborted()) throw new AppError('CANCELLED', 'error.render.cancelled');
        const samples = subFrameSamples(doc, f, preset, timeline);
        let bitmap: Buffer;
        if (samples.length === 1) {
          await win.seek(samples[0]!);
          bitmap = (await win.capture()).bitmap;
        } else {
          const shots: Buffer[] = [];
          for (const sf of samples) {
            if (aborted()) throw new AppError('CANCELLED', 'error.render.cancelled');
            await win.seek(sf);
            shots.push((await win.capture()).bitmap);
          }
          bitmap = averageBgraBuffers(shots);
        }
        await enc.write(bitmap);
        framesDone += 1;
        if ((f - chunk.start) % 10 === 9) report();
      }
      await enc.finish();
    } finally {
      encoders.delete(enc);
      enc.kill();
    }
    await rename(part, chunkFile(workDir, chunk.index));
  }

  let activeHardware: HardwareEncoder | undefined = options.hardware;

  async function renderChunk(win: RenderWindowLike, chunk: Chunk): Promise<void> {
    const startDone = framesDone;
    try {
      await encodeChunkWith(win, chunk, activeHardware);
    } catch (e) {
      if (activeHardware && !(e instanceof AppError && e.code === 'CANCELLED')) {
        // Fallback otomatis dari encoder hardware ke libx264 tanpa error bagi pengguna (T-095).
        activeHardware = undefined;
        framesDone = startDone;
        await rm(`${chunkFile(workDir, chunk.index)}.part`, { force: true });
        await encodeChunkWith(win, chunk, undefined);
      } else {
        throw e;
      }
    }
    completed.add(chunk.index);
    await saveManifest();
    report();
  }

  async function worker(): Promise<void> {
    if (pending.length === 0) return;
    const win = await deps.createWindow(size);
    windows.add(win);
    await win.load(doc);
    for (;;) {
      const chunk = pending[next++];
      if (!chunk || aborted()) return;
      await renderChunk(win, chunk);
    }
  }

  const cleanPartials = async () => {
    await Promise.all(chunks.map((c) => rm(`${chunkFile(workDir, c.index)}.part`, { force: true })));
  };

  try {
    const count = Math.max(1, Math.min(options.workers, pending.length));
    const results = await Promise.allSettled(
      Array.from({ length: count }, () =>
        worker().catch((e: unknown) => {
          internal.abort(); // satu pekerja gagal: hentikan yang lain, jangan buang waktu
          throw e;
        }),
      ),
    );
    const failure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (options.signal?.aborted) throw new AppError('CANCELLED', 'error.render.cancelled');
    if (failure) {
      // Galat pertama yang bukan akibat pembatalan internal adalah penyebab sebenarnya.
      const real = results.flatMap((r) => (r.status === 'rejected' && !(r.reason instanceof AppError && r.reason.code === 'CANCELLED') ? [r.reason as unknown] : []));
      throw real[0] ?? failure.reason;
    }

    // Sambungkan potongan (urut), tanpa encode ulang.
    const files = chunks.map((c) => chunkFile(workDir, c.index));
    const partOut = `${out}.part`;
    if (files.length === 1) await rename(files[0]!, partOut);
    else {
      const list = join(workDir, 'concat.txt');
      await writeFile(list, concatList(files));
      await deps.runFfmpeg(concatArgs(list, partOut));
    }
    const audioInputs = options.projectDir ? resolveAudioInputs(doc, options.projectDir) : [];
    if (audioInputs.length > 0) {
      const muxPart = `${out}.mux.mp4`;
      await deps.runFfmpeg(buildAudioMixArgs({ videoIn: partOut, out: muxPart, doc, inputs: audioInputs }));
      await rm(partOut, { force: true });
      await rename(muxPart, out);
    } else {
      await rename(partOut, out);
    }
    await manifestChain;
    await rm(workDir, { recursive: true, force: true });
    options.onProgress?.({ framesDone: framesTotal, framesTotal, chunksDone: chunks.length, chunksTotal: chunks.length, etaSeconds: 0 });
    return { out, frames: framesTotal, chunks: chunks.length, resumed, elapsedMs: now() - started };
  } catch (e) {
    for (const enc of encoders) enc.kill();
    await manifestChain.catch(() => undefined);
    await cleanPartials();
    await rm(`${out}.part`, { force: true });
    // Dibatalkan pengguna: tak ada yang perlu dilanjutkan, bersihkan semuanya. Gagal: potongan selesai disimpan untuk resume.
    if (options.signal?.aborted) await rm(workDir, { recursive: true, force: true });
    throw e;
  } finally {
    options.signal?.removeEventListener('abort', onExternalAbort);
    for (const w of windows) w.dispose();
  }
}
