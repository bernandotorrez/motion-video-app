import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEmptyProject, type ProjectDocumentData } from '@gerak/scene-spec';
import { resolveFfmpeg, runTool, spawnEncoder, probeVideo, type FfmpegPaths, type FfmpegProcess } from './ffmpeg';
import { runRenderJob, type RenderJobDeps, type RenderProgress, type RenderWindowLike } from './renderJob';

const tools: FfmpegPaths | undefined = resolveFfmpeg({ env: process.env, packaged: false, resourcesPath: '', platform: process.platform });
const W = 64;
const H = 48;
let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'gerak-render-'));
});
afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

function docOf(frames: number[]): ProjectDocumentData {
  const d = createEmptyProject({ title: 'Uji', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.settings.width = W;
  d.settings.height = H;
  d.scenes = frames.map((n, i) => ({ id: `s${i}`, storyboardId: `sb${i}`, name: `A${i}`, recipe: 'object-spotlight' as const, durationInFrames: n, durationLocked: false, background: { kind: 'solid' as const, color: '#000000' }, ambient: [], elements: [] }));
  return d;
}

interface Probe {
  windows: number;
  disposed: number;
  seeks: number[];
  active: Set<FfmpegProcess>;
  killed: number;
}

/** Jendela tiruan: bitmap BGRA berwarna berbeda per frame (abu-abu = frame % 256), lambat/gagal sesuai skenario. */
function fakeDeps(probe: Probe, opts: { delayMs?: number; failAtFrame?: number; onFrame?: (f: number) => void } = {}): RenderJobDeps {
  return {
    createWindow: async (size) => {
      probe.windows += 1;
      const win: RenderWindowLike & { frame: number } = {
        frame: 0,
        load: async () => undefined,
        seek: async (f) => {
          if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
          if (opts.failAtFrame !== undefined && f === opts.failAtFrame) throw new Error('jendela render jatuh');
          probe.seeks.push(f);
          win.frame = f;
          opts.onFrame?.(f);
        },
        capture: async () => {
          const bitmap = Buffer.alloc(size.width * size.height * 4, win.frame % 256);
          return { bitmap };
        },
        dispose: () => void (probe.disposed += 1),
      };
      return win;
    },
    spawnEncoder: (args) => {
      const p = spawnEncoder(tools!.ffmpeg, args);
      probe.active.add(p);
      return {
        write: (b) => p.write(b),
        finish: async () => {
          try {
            await p.finish();
          } finally {
            probe.active.delete(p);
          }
        },
        kill: () => {
          probe.active.delete(p);
          probe.killed += 1;
          p.kill();
        },
      };
    },
    runFfmpeg: async (args) => void (await runTool(tools!.ffmpeg, args)),
  };
}
const newProbe = (): Probe => ({ windows: 0, disposed: 0, seeks: [], active: new Set(), killed: 0 });
const dirOf = async (name: string) => join(root, name);

describe.skipIf(!tools)('runRenderJob (ffmpeg nyata, jendela tiruan)', () => {
  it('AC: keluaran lolos ffprobe — H.264, yuv420p, ukuran, fps dan jumlah frame tepat; potongan disambung tanpa celah', async () => {
    const doc = docOf([20, 15]); // 35 frame, potongan 8 → 5 potongan
    const probe = newProbe();
    const out = join(root, 'a.mp4');
    const progress: RenderProgress[] = [];
    const r = await runRenderJob(fakeDeps(probe), { doc, preset: 'standard', workers: 2, workDir: await dirOf('wa'), out, chunkFrames: 8, onProgress: (p) => progress.push(p) });
    expect(r).toMatchObject({ frames: 35, chunks: 5, resumed: 0 });
    const info = await probeVideo(tools!.ffprobe, out);
    expect(info).toMatchObject({ codec: 'h264', pixFmt: 'yuv420p', width: W, height: H, frames: 35 });
    expect(info.fps).toBeCloseTo(30, 3);
    expect(Math.abs(info.durationSec - 35 / 30)).toBeLessThan(1 / 30 + 1e-6);
    // Setiap frame digambar tepat sekali, semua frame ada.
    expect([...probe.seeks].sort((a, b) => a - b)).toEqual(Array.from({ length: 35 }, (_, i) => i));
    expect(probe.windows).toBe(2);
    expect(probe.disposed).toBe(2);
    expect(progress.at(-1)).toMatchObject({ framesDone: 35, framesTotal: 35, chunksDone: 5, chunksTotal: 5, etaSeconds: 0 });
    expect(progress.every((p, i) => i === 0 || p.framesDone >= progress[i - 1]!.framesDone)).toBe(true);
    // Folder kerja dibersihkan; tak ada berkas .part di samping hasil.
    await expect(stat(await dirOf('wa'))).rejects.toThrow();
    expect((await readdir(root)).filter((f) => f.endsWith('.part'))).toEqual([]);
  });

  it('urutan frame terjaga: tiap potongan memuat frame berurutan (kecerahan = nomor frame)', async () => {
    const doc = docOf([12]);
    const out = join(root, 'order.mp4');
    await runRenderJob(fakeDeps(newProbe()), { doc, preset: 'standard', workers: 3, workDir: await dirOf('wo'), out, chunkFrames: 4 });
    // Ambil luma frame ke-0, 5, 11 lewat ffmpeg: abu-abu naik sesuai nomor frame (toleransi kompresi).
    const luma = async (n: number) => {
      const raw = await runTool(tools!.ffmpeg, ['-v', 'error', '-i', out, '-vf', `select=eq(n\\,${n}),scale=1:1,format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-']);
      return raw.charCodeAt(0);
    };
    expect((await luma(0)) < (await luma(5))).toBe(true);
    expect((await luma(5)) < (await luma(11))).toBe(true);
  });

  it('hanya satu potongan: tanpa langkah concat; dokumen kosong ditolak jelas', async () => {
    const probe = newProbe();
    const out = join(root, 'single.mp4');
    const r = await runRenderJob(fakeDeps(probe), { doc: docOf([6]), preset: 'draft', workers: 4, workDir: await dirOf('ws'), out });
    expect(r.chunks).toBe(1);
    expect(probe.windows).toBe(1); // pekerja tak lebih banyak dari potongan
    expect((await probeVideo(tools!.ffprobe, out)).frames).toBe(6);
    await expect(runRenderJob(fakeDeps(newProbe()), { doc: docOf([]), preset: 'standard', workers: 1, workDir: await dirOf('we'), out: join(root, 'e.mp4') })).rejects.toMatchObject({ code: 'RENDER_FAILED', userMessage: 'error.render.empty' });
  });

  it('draft memperkecil ukuran keluaran (⅔, genap)', async () => {
    const out = join(root, 'draft.mp4');
    const doc = docOf([4]);
    doc.settings.width = 96;
    doc.settings.height = 54;
    await runRenderJob(fakeDeps(newProbe()), { doc, preset: 'draft', workers: 1, workDir: await dirOf('wd'), out });
    expect(await probeVideo(tools!.ffprobe, out)).toMatchObject({ width: 64, height: 36 });
  });

  it('AC: batal di tengah → semua proses ffmpeg mati, jendela ditutup, berkas partial dan folder kerja dibersihkan, tak ada hasil', async () => {
    const probe = newProbe();
    const controller = new AbortController();
    const out = join(root, 'cancel.mp4');
    const promise = runRenderJob(fakeDeps(probe, { delayMs: 5, onFrame: (f) => f === 12 && controller.abort() }), { doc: docOf([60]), preset: 'standard', workers: 2, workDir: await dirOf('wc'), out, chunkFrames: 10, signal: controller.signal });
    await expect(promise).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(probe.active.size).toBe(0);
    expect(probe.killed).toBeGreaterThan(0);
    expect(probe.disposed).toBe(probe.windows);
    await expect(stat(await dirOf('wc'))).rejects.toThrow();
    await expect(stat(out)).rejects.toThrow();
    await expect(stat(`${out}.part`)).rejects.toThrow();
    expect(probe.seeks.length).toBeLessThan(60); // berhenti, bukan menyelesaikan semuanya
  });

  it('sudah dibatalkan sebelum mulai → CANCELLED tanpa membuat berkas hasil', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(runRenderJob(fakeDeps(newProbe()), { doc: docOf([10]), preset: 'standard', workers: 1, workDir: await dirOf('wc2'), out: join(root, 'c2.mp4'), signal: controller.signal })).rejects.toMatchObject({ code: 'CANCELLED' });
    await expect(stat(join(root, 'c2.mp4'))).rejects.toThrow();
  });

  it('gagal di tengah: galat asli dilaporkan (bukan "dibatalkan"), proses mati, .part dibuang, potongan selesai disimpan untuk resume', async () => {
    const probe = newProbe();
    const workDir = await dirOf('wf');
    const out = join(root, 'fail.mp4');
    await expect(runRenderJob(fakeDeps(probe, { failAtFrame: 25 }), { doc: docOf([40]), preset: 'standard', workers: 1, workDir, out, chunkFrames: 10 })).rejects.toThrow('jendela render jatuh');
    expect(probe.active.size).toBe(0);
    const files = await readdir(workDir);
    expect(files.filter((f) => f.endsWith('.part'))).toEqual([]);
    expect(files).toEqual(expect.arrayContaining(['chunk-0000.mp4', 'chunk-0001.mp4', 'manifest.json']));
    await expect(stat(out)).rejects.toThrow();
  });

  it('resume: potongan selesai dilewati dan hasil akhir lengkap; dokumen berubah → mulai dari awal', async () => {
    const workDir = await dirOf('wf'); // sisa dari tes gagal di atas
    const probe = newProbe();
    const out = join(root, 'resumed.mp4');
    const r = await runRenderJob(fakeDeps(probe), { doc: docOf([40]), preset: 'standard', workers: 1, workDir, out, chunkFrames: 10, resume: true });
    expect(r.resumed).toBe(2);
    expect(Math.min(...probe.seeks)).toBe(20); // potongan 0–1 (frame 0–19) tak digambar ulang
    expect((await probeVideo(tools!.ffprobe, out)).frames).toBe(40);

    // Manifest milik dokumen lain tidak dipakai.
    const w2 = await dirOf('wf2');
    await expect(runRenderJob(fakeDeps(newProbe(), { failAtFrame: 15 }), { doc: docOf([30]), preset: 'standard', workers: 1, workDir: w2, out: join(root, 'x.mp4'), chunkFrames: 10 })).rejects.toThrow();
    const probe2 = newProbe();
    const r2 = await runRenderJob(fakeDeps(probe2), { doc: docOf([31]), preset: 'standard', workers: 1, workDir: w2, out: join(root, 'y.mp4'), chunkFrames: 10, resume: true });
    expect(r2.resumed).toBe(0);
    expect(Math.min(...probe2.seeks)).toBe(0);
  });

  it('T-149: ekspor kualitas high memakai sub-frame sampling (4 sampel/frame); standard tetap 1 sampel/frame', async () => {
    const pStd = newProbe();
    await runRenderJob(fakeDeps(pStd), { doc: docOf([6]), preset: 'standard', workers: 1, workDir: await dirOf('ws'), out: join(root, 'std.mp4'), chunkFrames: 6 });
    expect(pStd.seeks).toEqual([0, 1, 2, 3, 4, 5]);

    const pHigh = newProbe();
    const out = join(root, 'high.mp4');
    await runRenderJob(fakeDeps(pHigh), { doc: docOf([6]), preset: 'high', workers: 1, workDir: await dirOf('wh'), out, chunkFrames: 6 });
    expect(pHigh.seeks.length).toBe(24);
    expect(pHigh.seeks.slice(0, 4)).toEqual([0, 0, 0.0625, 0.1875]);
    expect((await probeVideo(tools!.ffprobe, out)).frames).toBe(6);
  });
});
