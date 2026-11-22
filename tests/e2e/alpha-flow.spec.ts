import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { lintSceneQuality, validateDocument, type ProjectDocumentData } from '@gerak/scene-spec';
import { resolveThemeColorFor, themeLibraryIdsByKind } from '@gerak/themes';
import { launchApp, type LaunchedApp } from './helpers/launch';

/**
 * T-109 — Alpha E2E (brief -> MP4) di Electron nyata dengan AI_REPLAY=1:
 * 1. brief -> storyboard -> animate (tema nyata cinematic-story + kawaii-explainer, pustaka SVG, LUT & look)
 * 2. verifikasi >= 80% adegan lolos Thumbnail Test (`lintSceneQuality`)
 * 3. verifikasi pratinjau Studio bebas warna hilang (#FF00FF), SVG pustaka nyata tergambar, edit di Studio
 * 4. ekspor MP4 nyata via render offscreen + ffmpeg & verifikasi stream video via ffprobe
 */
const haveFfmpeg = (() => {
  try {
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

let ctx: LaunchedApp;

test.beforeAll(async () => {
  ctx = await launchApp({ args: ['--lang=id'], env: { AI_REPLAY: '1', GERAK_E2E_FAKE_SECRETS: '1' } });
  const dir = join(ctx.userData, 'Proyek');
  expect((await ctx.page.evaluate((d) => window.gerak.invoke('settings:set', { projectsDir: d }), dir)).ok).toBe(true);
  expect((await ctx.page.evaluate(() => window.gerak.invoke('secrets:set', { ref: 'anthropic', key: 'replay-valid-0123456789' }))).ok).toBe(true);
  await ctx.page.evaluate(() => {
    const w = window as unknown as { __alphaEvents: { name: string; payload: { jobId: string; result?: Record<string, unknown>; error?: { message?: string } } }[] };
    w.__alphaEvents = [];
    for (const name of ['job:progress', 'job:delta', 'job:done', 'job:error'] as const) {
      window.gerak.on(name, (payload) => w.__alphaEvents.push({ name, payload: payload as { jobId: string; result?: Record<string, unknown>; error?: { message?: string } } }));
    }
  });
});

test.afterAll(async () => {
  await ctx.app.close();
});

async function waitForJob(jobId: string): Promise<Record<string, unknown>> {
  let done: { name: string; payload: { result?: Record<string, unknown>; error?: unknown } } | undefined;
  await expect
    .poll(
      async () => {
        done = await ctx.page.evaluate(
          (id) => (window as unknown as { __alphaEvents: { name: string; payload: { jobId: string; result?: Record<string, unknown>; error?: unknown } }[] }).__alphaEvents.find((e) => e.payload.jobId === id && (e.name === 'job:done' || e.name === 'job:error')),
          jobId,
        );
        return done?.name;
      },
      { timeout: 60_000 },
    )
    .toBe('job:done');
  return done!.payload.result ?? {};
}

function readProjectJson(projectId: string): ProjectDocumentData {
  const root = join(ctx.userData, 'Proyek');
  const folder = readdirSync(root).find((f) => f.endsWith(`-${projectId}`));
  return JSON.parse(readFileSync(join(root, folder!, 'project.json'), 'utf8')) as ProjectDocumentData;
}

test('Alpha E2E: brief → storyboard → animasi cinematic-story → edit Studio → ekspor MP4 & ≥80% lolos Thumbnail Test', async () => {
  test.skip(!haveFfmpeg, 'ffmpeg/ffprobe tidak ada di PATH');
  const brief = 'Kisah jalur rempah kerajaan maritim Nusantara';
  const created = await ctx.page.evaluate((b) => window.gerak.invoke('project:create', { title: 'Jejak Armada', brief: b, language: 'id', audience: 'umum', aspect: '9:16', themeId: 'cinematic-story' }), brief);
  expect(created.ok).toBe(true);
  if (!created.ok) return;
  const projectId = created.data.id;

  // 1. Brief -> storyboard
  const planned = await ctx.page.evaluate((id) => window.gerak.invoke('ai:plan', { projectId: id, durationSec: 30, quality: 'balanced', replace: false }), projectId);
  expect(planned.ok).toBe(true);
  if (!planned.ok) return;
  await waitForJob(planned.data.jobId);

  // 2. Storyboard -> animasi tema nyata
  const generated = await ctx.page.evaluate((id) => window.gerak.invoke('ai:generateScenes', { projectId: id, quality: 'balanced', criticMode: 'off' }), projectId);
  expect(generated.ok).toBe(true);
  if (!generated.ok) return;
  const genRes = await waitForJob(generated.data.jobId);
  expect(genRes).toMatchObject({ kind: 'scenes', ready: 6, error: 0, total: 6 });

  const doc = readProjectJson(projectId);
  expect(doc.scenes).toHaveLength(6);
  const v = validateDocument(doc, { resolveColor: (c) => resolveThemeColorFor('cinematic-story', c), libraryIds: themeLibraryIdsByKind() });
  expect(v.ok).toBe(true);

  // AC T-109: minimal 80% adegan lolos Thumbnail Test (`lintSceneQuality`).
  const passingCount = doc.scenes.filter((scene) => lintSceneQuality({ ...doc, scenes: [scene] }, { themeHasLook: true }).length === 0).length;
  expect(passingCount / doc.scenes.length).toBeGreaterThanOrEqual(0.8);

  // 3. Buka Studio, pastikan tema nyata tergambar (tanpa warna magenta #FF00FF & SVG prop/kit hadir), lalu edit.
  await ctx.page.evaluate((id) => {
    location.hash = `#/project/${id}/studio`;
  }, projectId);
  await ctx.page.getByRole('heading', { level: 1, name: 'Jejak Armada' }).waitFor();
  const player = ctx.page.locator('[data-gk-player]');
  await expect(player).toBeVisible();
  await expect.poll(async () => player.locator('[data-gk-art] svg').count()).toBeGreaterThan(0);

  const hasMagenta = await player.evaluate((el) => {
    const html = el.innerHTML.toUpperCase();
    return html.includes('#FF00FF') || html.includes('RGB(255, 0, 255)');
  });
  expect(hasMagenta).toBe(false);

  // Edit langsung lewat Studio Inspector: tambah 1 detik durasi adegan pertama.
  await ctx.page.getByRole('tab', { name: 'Adegan' }).click();
  const durInput = ctx.page.getByRole('textbox', { name: 'Durasi adegan (dtk)' });
  await durInput.click();
  await durInput.fill('6');
  await durInput.press('Enter');
  await expect.poll(() => readProjectJson(projectId).scenes[0]?.durationInFrames).toBe(180);

  // 4. Ekspor MP4 & verifikasi stream video nyata via ffprobe.
  const folder = readdirSync(join(ctx.userData, 'Proyek')).find((f) => f.endsWith(`-${projectId}`))!;
  const rendersDir = join(ctx.userData, 'Proyek', folder, 'renders');
  const started = await ctx.page.evaluate((id) => window.gerak.invoke('render:start', { projectId: id, preset: 'draft' }), projectId);
  expect(started.ok).toBe(true);
  if (!started.ok) return;
  const renderRes = (await waitForJob(started.data.jobId)) as { path: string; frames: number };
  expect(renderRes.path.startsWith(rendersDir)).toBe(true);
  expect(renderRes.frames).toBeGreaterThan(0);
  expect(existsSync(renderRes.path)).toBe(true);
  expect(statSync(renderRes.path).size).toBeGreaterThan(10_000);
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height', '-of', 'json', renderRes.path], { encoding: 'utf8' })) as {
    streams: { codec_name: string; width: number; height: number }[];
  };
  expect(probe.streams.some((s) => s.codec_name === 'h264' && s.width > 0 && s.height > 0)).toBe(true);
});

test('AC T-107 & CRITIC settings: kawaii-explainer replay (bulan berwajah) merender SVG tanpa magenta + ai.criticMode tersimpan', async () => {
  const brief = 'kenapa bulan seperti mengikuti kita';
  const created = await ctx.page.evaluate((b) => window.gerak.invoke('project:create', { title: 'Bulan Ikut Kita', brief: b, language: 'id', audience: 'umum', aspect: '9:16', themeId: 'kawaii-explainer' }), brief);
  expect(created.ok).toBe(true);
  if (!created.ok) return;
  const projectId = created.data.id;

  const planned = await ctx.page.evaluate((id) => window.gerak.invoke('ai:plan', { projectId: id, durationSec: 30, quality: 'balanced', replace: false }), projectId);
  expect(planned.ok).toBe(true);
  if (!planned.ok) return;
  await waitForJob(planned.data.jobId);

  const generated = await ctx.page.evaluate((id) => window.gerak.invoke('ai:generateScenes', { projectId: id, quality: 'balanced', criticMode: 'off' }), projectId);
  expect(generated.ok).toBe(true);
  if (!generated.ok) return;
  await waitForJob(generated.data.jobId);

  const doc = readProjectJson(projectId);
  expect(doc.scenes[0]?.elements.some((e) => e.type === 'illustration' && 'libraryId' in e.source && e.source.libraryId === 'kawaii/moon')).toBe(true);
  expect(doc.scenes[0]?.elements.some((e) => e.type === 'face' && e.talking === true)).toBe(true);

  await ctx.page.evaluate((id) => {
    location.hash = `#/project/${id}/studio`;
  }, projectId);
  await ctx.page.getByRole('heading', { level: 1, name: 'Bulan Ikut Kita' }).waitFor();
  const player = ctx.page.locator('[data-gk-player]');
  await expect.poll(async () => player.locator('[data-gk-face]').count()).toBeGreaterThan(0);
  await expect.poll(async () => player.locator('[data-gk-art] svg').count()).toBeGreaterThan(0);
  expect(await player.evaluate((el) => el.innerHTML.toUpperCase().includes('#FF00FF'))).toBe(false);

  // Mode CRITIC tersimpan di settings.
  const setRes = await ctx.page.evaluate(() => window.gerak.invoke('settings:set', { ai: { criticMode: 'full' } }));
  expect(setRes.ok).toBe(true);
  const got = await ctx.page.evaluate(() => window.gerak.invoke('settings:get', undefined));
  expect(got.ok && got.data.ai.criticMode).toBe('full');
});
