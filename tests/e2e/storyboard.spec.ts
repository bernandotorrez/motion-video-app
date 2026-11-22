import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { axeViolations, setTheme } from './helpers/axe';
import { launchApp, type LaunchedApp } from './helpers/launch';

/**
 * Layar Storyboard di Electron nyata dengan AI_REPLAY. Proyek dan brief sama dengan pipeline.spec supaya memakai fixture
 * PLAN yang sama; fixture "buat ulang adegan 3" dibuat oleh `pnpm --filter @gerak/ai fixtures:synthetic`.
 */
const BRIEF = 'Jelaskan kenapa langit berwarna biru untuk anak SD';
const ORIGINAL = ['Pertanyaan besar', 'Cahaya itu putih', 'Biru paling terpencar', 'Langit jadi biru', 'Senja jingga', 'Sampai jumpa'];

let ctx: LaunchedApp;
let projectId = '';

test.beforeAll(async () => {
  ctx = await launchApp({ args: ['--lang=id'], env: { AI_REPLAY: '1', GERAK_E2E_FAKE_SECRETS: '1' } });
  const { page } = ctx;
  await page.evaluate((d) => window.gerak.invoke('settings:set', { projectsDir: d }), join(ctx.userData, 'Proyek'));
  await page.evaluate(() => window.gerak.invoke('secrets:set', { ref: 'anthropic', key: 'replay-valid-0123456789' }));
  const created = await page.evaluate((brief) => window.gerak.invoke('project:create', { title: 'Langit', brief, language: 'id', audience: 'anak SD', aspect: '9:16', themeId: 'kids-cartoon' }), BRIEF);
  if (!created.ok) throw new Error('project:create gagal');
  projectId = created.data.id;
  await page.evaluate(() => {
    const w = window as unknown as { __done: string[] };
    w.__done = [];
    window.gerak.on('job:done', (p) => w.__done.push(p.jobId));
  });
  const planned = await page.evaluate((id) => window.gerak.invoke('ai:plan', { projectId: id, durationSec: 30, quality: 'balanced', replace: false }), projectId);
  if (!planned.ok) throw new Error('ai:plan gagal');
  await expect.poll(() => page.evaluate((j) => (window as unknown as { __done: string[] }).__done.includes(j), planned.data.jobId)).toBe(true);
  await page.evaluate((id) => {
    location.hash = `#/project/${id}/storyboard`;
  }, projectId);
  await page.getByRole('heading', { level: 1, name: 'Storyboard' }).waitFor();
});
test.afterAll(async () => {
  await ctx.app.close();
});

const projectJson = () => {
  const root = join(ctx.userData, 'Proyek');
  const folder = readdirSync(root).find((f) => f.endsWith(`-${projectId}`));
  return JSON.parse(readFileSync(join(root, folder!, 'project.json'), 'utf8')) as {
    storyboard: { id: string; title: string; order: number; narration: string; status: string }[];
  };
};
const cardTitles = () => ctx.page.getByRole('article').getByLabel('Judul adegan').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));

test('storyboard hasil rencana tampil sebagai 6 kartu berurutan dengan ringkasan', async () => {
  await expect(ctx.page.getByRole('article')).toHaveCount(6);
  expect(await cardTitles()).toEqual(ORIGINAL);
  await expect(ctx.page.getByText('6 adegan · 30 dtk')).toBeVisible();
  await expect(ctx.page.getByRole('button', { name: 'Buat animasi' })).toBeEnabled();
});

test('AC: regenerate HANYA mengubah adegan target (adegan lain dan urutannya sama persis di project.json)', async () => {
  const before = projectJson();
  await ctx.page.getByRole('button', { name: 'Aksi adegan 3' }).click();
  await ctx.page.getByRole('menuitem', { name: 'Buat ulang adegan ini' }).click();
  await expect(ctx.page.getByLabel('Judul adegan').nth(2)).toHaveValue('Biru menyebar ke mana-mana', { timeout: 20_000 });
  await expect(ctx.page.getByText(/AI sedang bekerja/)).toHaveCount(0);
  const after = projectJson();
  expect(after.storyboard).toHaveLength(6);
  for (const i of [0, 1, 3, 4, 5]) expect(after.storyboard[i]).toEqual(before.storyboard[i]);
  expect(after.storyboard[2]).toMatchObject({ id: before.storyboard[2]!.id, order: 2, title: 'Biru menyebar ke mana-mana', status: 'draft' });
  expect(after.storyboard[2]!.narration).not.toBe(before.storyboard[2]!.narration);
});

test('AC: reorder dengan keyboard (Alt+↓ pada pegangan) tersimpan di project.json dan bertahan setelah muat ulang', async () => {
  const { page } = ctx;
  await page.getByRole('button', { name: 'Pindahkan adegan 1' }).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.getByRole('status').filter({ hasText: 'dipindah ke posisi 2 dari 6' })).toHaveCount(1);
  await expect.poll(() => projectJson().storyboard.slice().sort((a, b) => a.order - b.order).map((s) => s.title).slice(0, 2)).toEqual(['Cahaya itu putih', 'Pertanyaan besar']);
  await expect(page.getByText('Tersimpan')).toBeVisible();
  await page.reload();
  await page.getByRole('heading', { level: 1, name: 'Storyboard' }).waitFor();
  expect((await cardTitles()).slice(0, 3)).toEqual(['Cahaya itu putih', 'Pertanyaan besar', 'Biru menyebar ke mana-mana']);
});

test('edit narasi tersimpan otomatis; peringatan narasi terlalu panjang berteks', async () => {
  const { page } = ctx;
  const narration = page.getByRole('article').nth(0).getByLabel('Narasi');
  await narration.fill(Array(60).fill('kata').join(' '));
  await expect(page.getByText(/Narasi mungkin terlalu panjang: 60 kata/)).toBeVisible();
  await expect.poll(() => projectJson().storyboard.some((s) => s.narration.split(' ').length === 60)).toBe(true);
});

test('axe di Electron nyata (termasuk kontras) di 3 tema', async () => {
  for (const theme of ['dark', 'light', 'hc']) {
    await setTheme(ctx.page, theme);
    expect(await axeViolations(ctx.page), theme).toEqual([]);
  }
});
