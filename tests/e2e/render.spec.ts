import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

/**
 * Ekspor MP4 end-to-end (T-088/T-089): jendela offscreen nyata + ffmpeg nyata, dipantau lewat event job:* seperti UI.
 * Perlu ffmpeg/ffprobe di PATH (dev) — dilewati bila tidak ada.
 */
const haveFfmpeg = (() => {
  try {
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
test.skip(!haveFfmpeg, 'ffmpeg/ffprobe tidak ada di PATH');

let ctx: LaunchedApp;
const fixture = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'spec-v3.json'), 'utf8')) as {
  meta: { title: string };
  settings: Record<string, unknown>;
  scenes: Record<string, unknown>[];
};

test.beforeAll(async () => {
  ctx = await launchApp({ args: ['--lang=id'], env: { GERAK_E2E_FAKE_SECRETS: '1' } });
  const { page } = ctx;
  await page.evaluate((d) => window.gerak.invoke('settings:set', { projectsDir: d }), join(ctx.userData, 'Proyek'));
  await page.evaluate(() => {
    const w = window as unknown as { __jobs: Record<string, { done?: unknown; error?: unknown; deltas: unknown[] }> };
    w.__jobs = {};
    const slot = (id: string) => (w.__jobs[id] ??= { deltas: [] });
    window.gerak.on('job:done', (p) => void (slot(p.jobId).done = p.result));
    window.gerak.on('job:error', (p) => void (slot(p.jobId).error = p.error));
    window.gerak.on('job:delta', (p) => slot(p.jobId).deltas.push(p.payload));
  });
});
test.afterAll(async () => {
  await ctx.app.close();
});

/** Membuat proyek dari fixture (opsional diubah) dan mengembalikan id + folder renders. */
async function makeProject(edit?: (doc: typeof fixture) => void): Promise<{ id: string; rendersDir: string }> {
  const { page } = ctx;
  const created = await page.evaluate(() => window.gerak.invoke('project:create', { title: 'Ekspor', brief: 'x', language: 'id', aspect: '9:16', themeId: 'kids-cartoon' }));
  if (!created.ok) throw new Error('project:create gagal');
  const id = created.data.id;
  const doc = structuredClone(fixture) as typeof fixture & { id: string };
  doc.id = id;
  edit?.(doc);
  const saved = await page.evaluate(([i, d]) => window.gerak.invoke('project:save', { id: i as string, doc: d as never }), [id, doc] as const);
  if (!saved.ok) throw new Error(`project:save gagal: ${JSON.stringify(saved)}`);
  return { id, rendersDir: join(ctx.userData, 'Proyek', readdirSync(join(ctx.userData, 'Proyek')).find((n) => n.endsWith(id))!, 'renders') };
}

const startRender = async (projectId: string, preset: 'draft' | 'standard' | 'high') => {
  const r = await ctx.page.evaluate(([id, p]) => window.gerak.invoke('render:start', { projectId: id as string, preset: p as 'draft' }), [projectId, preset] as const);
  if (!r.ok) throw new Error(`render:start gagal: ${JSON.stringify(r.error)}`);
  return r.data.jobId;
};
const job = (jobId: string) => ctx.page.evaluate((id) => (window as unknown as { __jobs: Record<string, unknown> }).__jobs[id] as { done?: { path: string; frames: number; elapsedMs: number }; error?: { code: string; userMessage: string }; deltas: { framesDone: number; framesTotal: number; etaSeconds?: number }[] } | undefined, jobId);
const probe = (file: string) => {
  const out = execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,pix_fmt,width,height,r_frame_rate,nb_read_frames,duration', '-of', 'json', file], { encoding: 'utf8' });
  return (JSON.parse(out) as { streams: Record<string, string | number>[] }).streams[0]!;
};

test('AC: ekspor draft fixture 9:16 → MP4 H.264 yuv420p, ukuran ⅔, fps dan jumlah frame tepat; kemajuan dan ETA dilaporkan', async () => {
  const { id, rendersDir } = await makeProject();
  const jobId = await startRender(id, 'draft');
  await expect.poll(async () => (await job(jobId))?.done ?? (await job(jobId))?.error, { timeout: 120_000 }).toBeTruthy();
  const j = (await job(jobId))!;
  expect(j.error).toBeUndefined();
  expect(j.done!.frames).toBe(165);
  expect(existsSync(j.done!.path)).toBe(true);
  expect(j.done!.path.startsWith(rendersDir)).toBe(true);
  const s = probe(j.done!.path);
  expect(s).toMatchObject({ codec_name: 'h264', pix_fmt: 'yuv420p', width: 720, height: 1280, nb_read_frames: '165' });
  expect(s['r_frame_rate']).toBe('30/1');
  expect(Math.abs(Number(s['duration']) - 165 / 30)).toBeLessThan(1 / 30 + 1e-3);
  // Inspeksi manual: GERAK_E2E_SHOTS=<folder> menyalin satu frame hasil ekspor.
  const shots = process.env['GERAK_E2E_SHOTS'];
  if (shots) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', j.done!.path, '-vf', 'select=eq(n\\,100)', '-frames:v', '1', join(shots, 'export-frame.png')]);
  expect(j.deltas.length).toBeGreaterThan(0);
  expect(j.deltas.at(-1)).toMatchObject({ framesDone: 165, framesTotal: 165 });
  // Folder kerja dibersihkan; tak ada berkas sementara di renders/.
  expect(readdirSync(rendersDir).filter((f) => f.startsWith('.work-') || f.endsWith('.part'))).toEqual([]);
});

test('AC: batal di tengah → job:error CANCELLED, ffmpeg mati, berkas partial dan folder kerja bersih, tanpa hasil', async () => {
  const { id, rendersDir } = await makeProject((d) => {
    d.scenes = Array.from({ length: 4 }, (_, i) => ({ ...d.scenes[0]!, id: i === 0 ? (d.scenes[0]!['id'] as string) : `batal${i}x`, durationInFrames: 150 }));
  });
  const jobId = await startRender(id, 'high');
  await expect.poll(async () => (await job(jobId))?.deltas.length ?? 0, { timeout: 60_000 }).toBeGreaterThan(0);
  await ctx.page.evaluate((j) => window.gerak.invoke('render:cancel', { jobId: j }), jobId);
  await expect.poll(async () => (await job(jobId))?.error?.code, { timeout: 30_000 }).toBe('CANCELLED');
  await expect.poll(() => readdirSync(rendersDir), { timeout: 10_000 }).toEqual([]);
  // Tidak ada proses ffmpeg yatim yang masih menulis ke folder proyek ini.
  const ps = execFileSync('ps', ['-axo', 'command='], { encoding: 'utf8' });
  expect(ps.split('\n').filter((l) => l.includes('ffmpeg') && l.includes(rendersDir))).toEqual([]);
});

test('ekspor kedua pada proyek yang sama saat masih berjalan ditolak; proyek tanpa adegan ditolak jelas', async () => {
  const { page } = ctx;
  const { id } = await makeProject((d) => {
    d.scenes = Array.from({ length: 4 }, (_, i) => ({ ...d.scenes[0]!, id: i === 0 ? (d.scenes[0]!['id'] as string) : `dua${i}x`, durationInFrames: 150 }));
  });
  const jobId = await startRender(id, 'draft');
  const second = await page.evaluate((i) => window.gerak.invoke('render:start', { projectId: i, preset: 'draft' }), id);
  expect(second).toMatchObject({ ok: false, error: { userMessage: 'error.render.busy' } });
  await page.evaluate((j) => window.gerak.invoke('render:cancel', { jobId: j }), jobId);
  await expect.poll(async () => (await job(jobId))?.error?.code, { timeout: 30_000 }).toBe('CANCELLED');

  const empty = await page.evaluate(() => window.gerak.invoke('project:create', { title: 'Kosong', brief: 'x', language: 'id', aspect: '9:16', themeId: 'kids-cartoon' }));
  if (!empty.ok) throw new Error('create gagal');
  const r = await page.evaluate((i) => window.gerak.invoke('render:start', { projectId: i, preset: 'draft' }), empty.data.id);
  expect(r).toMatchObject({ ok: false, error: { code: 'RENDER_FAILED', userMessage: 'error.render.empty' } });
});

test('AC kinerja: 30 dtk 1080p30 (900 frame) selesai ≤ 90 dtk di mesin ini', async () => {
  test.setTimeout(240_000);
  const { page } = ctx;
  await page.evaluate(() => window.gerak.invoke('settings:set', { render: { workers: 4 } }));
  const { id } = await makeProject((d) => {
    d.settings = { ...d.settings, aspect: '16:9', width: 1920, height: 1080, fps: 30 };
    d.scenes = Array.from({ length: 6 }, (_, i) => ({ ...d.scenes[0]!, id: i === 0 ? (d.scenes[0]!['id'] as string) : `kinerja${i}x`, durationInFrames: 150 }));
  });
  const started = Date.now();
  const jobId = await startRender(id, 'standard');
  await expect.poll(async () => (await job(jobId))?.done ?? (await job(jobId))?.error, { timeout: 200_000 }).toBeTruthy();
  const j = (await job(jobId))!;
  expect(j.error).toBeUndefined();
  const wall = (Date.now() - started) / 1000;
  console.log(`KINERJA ekspor 900 frame 1920×1080 @30 (4 pekerja): ${wall.toFixed(1)} dtk (job: ${(j.done!.elapsedMs / 1000).toFixed(1)} dtk, ${(900 / (j.done!.elapsedMs / 1000)).toFixed(1)} fps)`);
  expect(j.done!.elapsedMs / 1000).toBeLessThanOrEqual(90);
  const s = probe(j.done!.path);
  expect(s).toMatchObject({ codec_name: 'h264', pix_fmt: 'yuv420p', width: 1920, height: 1080, nb_read_frames: '900' });
  expect(statSync(j.done!.path).size).toBeGreaterThan(10_000);
});
