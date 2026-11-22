import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

/** Beranda di Electron nyata. Alur AI penuh diuji di pipeline.spec (replay); di sini UI + galat tanpa key. */
let ctx: LaunchedApp;
test.beforeAll(async () => {
  ctx = await launchApp({ args: ['--lang=id'], env: { GERAK_E2E_FAKE_SECRETS: '1' } });
  await ctx.page.evaluate((d) => window.gerak.invoke('settings:set', { projectsDir: d }), join(ctx.userData, 'Proyek'));
  await ctx.page.reload();
  await ctx.page.getByRole('heading', { level: 1, name: 'Mau bikin video apa hari ini?' }).waitFor();
});
test.afterAll(async () => {
  await ctx.app.close();
});

test('tanpa key: Ctrl+Enter menampilkan pesan jelas, tetap di Beranda, dan tidak menyisakan proyek yatim', async () => {
  const { page } = ctx;
  await page.getByLabel('Ide videomu').fill('Jelaskan kenapa langit berwarna biru untuk anak SD');
  await page.keyboard.press('Control+Enter');
  await expect(page.getByText('Key belum disimpan.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Mau bikin video apa hari ini?' })).toBeVisible();
  await expect.poll(async () => page.evaluate(() => window.gerak.invoke('project:list', {}))).toEqual({ ok: true, data: [] });
  await expect(page.getByLabel('Ide videomu')).toHaveValue('Jelaskan kenapa langit berwarna biru untuk anak SD');
});

test('opsi terakhir diingat setelah muat ulang; contoh mengisi brief dan opsi', async () => {
  const { page } = ctx;
  await page.getByRole('button', { name: /9:16 · 30 dtk · Flat 2D/ }).click();
  const panel = page.getByRole('dialog', { name: 'Opsi video' });
  await panel.getByRole('radio', { name: '16:9 YouTube' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /16:9 · 30 dtk · Flat 2D/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /16:9 · 30 dtk · Flat 2D/ })).toBeVisible();
  await page.getByRole('button', { name: /Fakta sains untuk anak/ }).click();
  await expect(page.getByLabel('Ide videomu')).toBeFocused();
  await expect(page.getByRole('button', { name: /9:16 · 30 dtk · Kartun Anak/ })).toBeVisible();
  expect(await page.getByLabel('Ide videomu').inputValue()).toContain('langit berwarna biru');
});

test('Ctrl+N memfokuskan kotak prompt dari mana pun di Beranda', async () => {
  const { page } = ctx;
  await page.getByRole('link', { name: 'Lihat semua' }).focus();
  await page.keyboard.press('Control+n');
  await expect(page.getByLabel('Ide videomu')).toBeFocused();
});
