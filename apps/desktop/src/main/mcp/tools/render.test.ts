import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '@gerak/ipc-contract';
import { createEmptyProject } from '@gerak/scene-spec';
import { ctxFor, fakeServices, textOf } from '../testing/fakeServices';
import type { McpServices, McpToolContext } from '../types';
import { renderTool } from './render';

const estimate = { preset: 'draft', width: 360, height: 640, fps: 30, frames: 150, durationSec: 5, approxMB: 1, approxSeconds: 2 };
const base = () => createEmptyProject({ title: 'Uji', aspect: '9:16', themeId: 'cinematic-story', id: 'p1', seed: 1 });

/** Layanan render palsu: `start` menjalankan `script(jobId, services)` setelah mengembalikan jobId (seperti RenderService asli). */
function setup(script: (jobId: string, s: McpServices) => void | Promise<void>, startError?: AppError) {
  const cancel = vi.fn();
  const start = vi.fn(async () => {
    if (startError) throw startError;
    setTimeout(() => void script('j1', t.services), 0);
    return { jobId: 'j1' };
  });
  const t = fakeServices({ docs: [base()] }, { render: { start, cancel, estimate: async () => estimate, whenIdle: async () => undefined } as never });
  return { ...t, start, cancel };
}
const run = (t: ReturnType<typeof setup>, input: Record<string, unknown> = {}, ctx: Partial<McpToolContext> = {}) =>
  renderTool.run(renderTool.input.parse({ projectId: 'p1', ...input }), { ...ctxFor(t.services), ...ctx });

describe('gerak_render', () => {
  it('sukses: path di renders/ proyek, ukuran dari berkas, progres diteruskan, job dicatat aktif', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gerak-render-tool-'));
    await mkdir(join(dir, 'renders'));
    const file = join(dir, 'renders', 'video-draft.mp4');
    await writeFile(file, Buffer.alloc(1234));
    const t = setup(async (jobId, s) => {
      s.jobs.emitter.progress(jobId, 'render', 40, 'setengah');
      s.jobs.emitter.done(jobId, { kind: 'render', path: file, frames: 150, elapsedMs: 900, resumed: 0 });
    });
    const progress: [number, string | undefined][] = [];
    const r = await run(t, { preset: 'draft' }, { progress: (p, m) => void progress.push([p, m]) });
    expect(r.isError).toBeFalsy();
    expect(JSON.parse(textOf(r))).toEqual({ path: file, durationSec: 5, width: 360, height: 640, bytes: 1234 });
    expect(t.start).toHaveBeenCalledWith({ projectId: 'p1', preset: 'draft' });
    expect(progress).toEqual([[40, 'setengah']]);
    expect(t.services.jobs.active()).toEqual([]);
  });

  it('stripCode diteruskan ke RenderService', async () => {
    const t = setup(async (jobId, s) => s.jobs.emitter.done(jobId, { kind: 'render', path: '/x/renders/a.mp4', frames: 1, elapsedMs: 1, resumed: 0 }));
    await run(t, { stripCode: true });
    expect(t.start).toHaveBeenCalledWith({ projectId: 'p1', stripCode: true });
  });

  it('busy → isError "sedang diekspor" tanpa menggantung (Review Focus 4)', async () => {
    const t = setup(() => undefined, new AppError('VALIDATION', 'error.render.busy'));
    const r = await run(t);
    expect(r.isError).toBe(true);
    expect(textOf(r)).toMatch(/already being exported/i);
    expect(t.services.jobs.active()).toEqual([]);
  });

  it('PRO_REQUIRED, FORBIDDEN, kosong dan ffmpeg hilang diterjemahkan ke teks singkat dengan jalan keluar', async () => {
    const cases: [AppError, RegExp][] = [
      [new AppError('PRO_REQUIRED', 'error.render.codeScenePro'), /stripCode/],
      [new AppError('FORBIDDEN', 'error.render.codeNotRunnable'), /approve|stripCode/i],
      [new AppError('RENDER_FAILED', 'error.render.empty'), /gerak_write_scene/],
      [new AppError('FFMPEG_MISSING', 'error.render.ffmpegMissing'), /ffmpeg/i],
    ];
    for (const [err, expected] of cases) {
      const r = await run(setup(() => undefined, err));
      expect(r.isError, err.userMessage).toBe(true);
      expect(textOf(r)).toMatch(expected);
      expect(textOf(r)).not.toContain('error.render');
    }
  });

  it('galat job saat berjalan (RENDER_FAILED) → isError', async () => {
    const t = setup(async (jobId, s) => s.jobs.emitter.error(jobId, { code: 'RENDER_FAILED', userMessage: 'error.render.failed', retryable: true }));
    const r = await run(t);
    expect(r.isError).toBe(true);
    expect(textOf(r)).toMatch(/failed/i);
  });

  it('ctx.signal abort → cancel(jobId) dipanggil dan alat selesai dengan isError "cancelled"', async () => {
    const ac = new AbortController();
    const t = setup(() => undefined);
    t.cancel.mockImplementation((jobId: string) => t.services.jobs.emitter.error(jobId, { code: 'CANCELLED', userMessage: 'error.render.cancelled', retryable: false }));
    const pending = run(t, {}, { signal: ac.signal });
    await new Promise((r) => setTimeout(r, 10));
    ac.abort();
    const r = await pending;
    expect(t.cancel).toHaveBeenCalledWith('j1');
    expect(r.isError).toBe(true);
    expect(textOf(r)).toMatch(/cancel/i);
  });

  it('signal yang sudah abort sebelum job mulai → tetap membatalkan job, tidak menggantung', async () => {
    const ac = new AbortController();
    ac.abort();
    const t = setup(() => undefined);
    t.cancel.mockImplementation((jobId: string) => t.services.jobs.emitter.error(jobId, { code: 'CANCELLED', userMessage: 'error.render.cancelled', retryable: false }));
    const r = await run(t, {}, { signal: ac.signal });
    expect(t.cancel).toHaveBeenCalledWith('j1');
    expect(r.isError).toBe(true);
  });

  it('projectId tak dikenal → isError dengan id yang sah, render tak dimulai', async () => {
    const t = setup(() => undefined);
    const r = await renderTool.run(renderTool.input.parse({ projectId: 'nope' }), ctxFor(t.services));
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('p1');
    expect(t.start).not.toHaveBeenCalled();
  });
});
