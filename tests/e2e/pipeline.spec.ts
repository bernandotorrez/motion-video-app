import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

/**
 * Alur AI utuh lewat IPC tanpa key nyata maupun jaringan (AI_REPLAY=1): brief → storyboard → adegan, lalu dibaca
 * LANGSUNG dari project.json di disk. Fixture sintetis dibuat oleh `pnpm --filter @gerak/ai fixtures:synthetic`.
 */
const BRIEF = 'Jelaskan kenapa langit berwarna biru untuk anak SD';

let ctx: LaunchedApp;
let projectId = '';

test.beforeAll(async () => {
  ctx = await launchApp({ env: { AI_REPLAY: '1', GERAK_E2E_FAKE_SECRETS: '1' } });
  const dir = join(ctx.userData, 'Proyek');
  expect((await ctx.page.evaluate((d) => window.gerak.invoke('settings:set', { projectsDir: d }), dir)).ok).toBe(true);
  expect((await ctx.page.evaluate(() => window.gerak.invoke('secrets:set', { ref: 'anthropic', key: 'replay-valid-0123456789' }))).ok).toBe(true);
  const created = await ctx.page.evaluate((brief) => window.gerak.invoke('project:create', { title: 'Langit', brief, language: 'id', audience: 'anak SD', aspect: '9:16', themeId: 'kids-cartoon' }), BRIEF);
  if (!created.ok) throw new Error('project:create gagal');
  projectId = created.data.id;
  await ctx.page.evaluate(() => {
    const w = window as unknown as { __events: { name: string; payload: { jobId: string } }[] };
    w.__events = [];
    for (const name of ['job:progress', 'job:delta', 'job:done', 'job:error'] as const) window.gerak.on(name, (payload) => w.__events.push({ name, payload }));
  });
});
test.afterAll(async () => {
  await ctx.app.close();
});

const projectJson = () => {
  const root = join(ctx.userData, 'Proyek');
  const folder = readdirSync(root).find((f) => f.endsWith(`-${projectId}`));
  return JSON.parse(readFileSync(join(root, folder!, 'project.json'), 'utf8')) as {
    storyboard: { id: string; title: string; status: string; order: number }[];
    scenes: { id: string; storyboardId: string; durationInFrames: number; elements: unknown[] }[];
  };
};

type Ev = { name: string; payload: { jobId: string; result?: Record<string, unknown>; error?: { code: string }; kind?: string; pct?: number } };
const events = (jobId: string) => ctx.page.evaluate((id) => (window as unknown as { __events: Ev[] }).__events.filter((e) => e.payload.jobId === id), jobId);
async function finished(jobId: string): Promise<Ev> {
  let last: Ev | undefined;
  await expect
    .poll(async () => {
      last = (await events(jobId)).find((e) => e.name === 'job:done' || e.name === 'job:error');
      return last?.name;
    }, { timeout: 60_000 })
    .toBeTruthy();
  return last!;
}

test('brief → storyboard → adegan tersimpan di project.json (AC T-049)', async () => {
  const planned = await ctx.page.evaluate((id) => window.gerak.invoke('ai:plan', { projectId: id, durationSec: 30, quality: 'balanced', replace: false }), projectId);
  expect(planned.ok).toBe(true);
  if (!planned.ok) return;
  const planDone = await finished(planned.data.jobId);
  expect(planDone.name).toBe('job:done');
  expect(planDone.payload.result).toMatchObject({ kind: 'plan', title: 'Kenapa Langit Biru?', sceneCount: 6 });

  const afterPlan = projectJson();
  expect(afterPlan.storyboard.map((s) => s.title)).toEqual(['Pertanyaan besar', 'Cahaya itu putih', 'Biru paling terpencar', 'Langit jadi biru', 'Senja jingga', 'Sampai jumpa']);
  expect(afterPlan.storyboard.every((s) => s.status === 'draft')).toBe(true);
  expect(afterPlan.scenes).toEqual([]);
  // Kartu storyboard mengalir satu per satu sebelum selesai.
  const deltas = (await events(planned.data.jobId)).filter((e) => e.name === 'job:delta');
  expect(deltas).toHaveLength(6);

  const generated = await ctx.page.evaluate((id) => window.gerak.invoke('ai:generateScenes', { projectId: id, quality: 'balanced', criticMode: 'off' }), projectId);
  expect(generated.ok).toBe(true);
  if (!generated.ok) return;
  const genDone = await finished(generated.data.jobId);
  expect(genDone.name).toBe('job:done');
  expect(genDone.payload.result).toMatchObject({ kind: 'scenes', ready: 6, error: 0, cancelled: 0, total: 6 });

  const after = projectJson();
  expect(after.scenes).toHaveLength(6);
  expect(after.scenes.map((s) => s.storyboardId)).toEqual(after.storyboard.map((s) => s.id));
  expect(after.storyboard.every((s) => s.status === 'ready')).toBe(true);
  expect(after.scenes.every((s) => s.elements.length > 0)).toBe(true);
  expect(after.scenes.map((s) => s.durationInFrames)).toEqual([120, 150, 150, 150, 180, 150]);
  const pcts = (await events(generated.data.jobId)).filter((e) => e.name === 'job:progress').map((e) => e.payload.pct!);
  expect(pcts.at(-1)).toBe(100);
});

test('rencana ulang pada proyek yang sudah punya adegan ditolak tanpa replace, dan ai:cancel pada job tak dikenal tidak melempar', async () => {
  const again = await ctx.page.evaluate((id) => window.gerak.invoke('ai:plan', { projectId: id, durationSec: 30, quality: 'balanced', replace: false }), projectId);
  // Proyek sudah punya adegan → ditolak tanpa replace:true (data tidak dibuang diam-diam).
  expect(again).toMatchObject({ ok: false, error: { code: 'VALIDATION', userMessage: 'error.ai.hasScenes' } });
  expect(await ctx.page.evaluate(() => window.gerak.invoke('ai:cancel', { jobId: 'tidak-ada' }))).toEqual({ ok: true, data: undefined });
});

test('tanpa key → AUTH_INVALID langsung dari pemanggilan', async () => {
  const other = await launchApp({ env: { AI_REPLAY: '1', GERAK_E2E_FAKE_SECRETS: '1' } });
  try {
    await other.page.evaluate((d) => window.gerak.invoke('settings:set', { projectsDir: d }), join(other.userData, 'Proyek'));
    const c = await other.page.evaluate(() => window.gerak.invoke('project:create', { title: 'X', brief: 'ide', aspect: '9:16', themeId: 'flat-2d' }));
    if (!c.ok) throw new Error('create gagal');
    const r = await other.page.evaluate((id) => window.gerak.invoke('ai:plan', { projectId: id, durationSec: 30, quality: 'balanced', replace: false }), c.data.id);
    expect(r).toMatchObject({ ok: false, error: { code: 'AUTH_INVALID', userMessage: 'error.secrets.missing' } });
  } finally {
    await other.app.close();
  }
});
