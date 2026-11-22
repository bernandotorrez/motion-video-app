import { expect, test } from '@playwright/test';
import { axeViolations, setTheme } from './helpers/axe';
import { launchApp, type LaunchedApp } from './helpers/launch';

/** Layar Pengaturan di Electron nyata: tema/skala/gerak diterapkan langsung dan bertahan; key bisa dihapus. */
let ctx: LaunchedApp;
test.beforeAll(async () => {
  ctx = await launchApp({ args: ['--lang=id'], env: { GERAK_E2E_FAKE_SECRETS: '1' } });
  await ctx.page.evaluate(() => window.gerak.invoke('secrets:set', { ref: 'anthropic', key: 'replay-valid-0123456789' }));
  await ctx.page.evaluate(() => {
    location.hash = '#/settings';
  });
  await ctx.page.getByRole('heading', { level: 1, name: 'Pengaturan' }).waitFor();
});
test.afterAll(async () => {
  await ctx.app.close();
});

/** Radio RAC menyembunyikan <input>; pengguna mengklik label-nya, begitu juga tes. */
const choose = (group: string, name: string) => ctx.page.getByRole('radiogroup', { name: group }).locator('label').filter({ hasText: new RegExp(`^${name}$`) }).click();

const html = (attr: string) => ctx.page.evaluate((a) => document.documentElement.getAttribute(a), attr);

test('AC: tema, skala UI, dan kurangi gerak langsung diterapkan ke dokumen dan bertahan setelah muat ulang', async () => {
  const { page } = ctx;
  await page.getByRole('tab', { name: 'Tampilan & Aksesibilitas', exact: true }).click();
  await choose('Tema', 'Gelap');
  await expect.poll(() => html('data-theme')).toBe('dark');
  await choose('Tema', 'Kontras tinggi');
  await expect.poll(() => html('data-theme')).toBe('hc');
  await choose('Kurangi gerak', 'Selalu kurangi');
  await expect.poll(() => html('data-reduced-motion')).toBe('true');

  const slider = page.getByRole('slider', { name: /Skala UI/ });
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('17.6px'); // 16 × 1,10
  await expect(page.getByText('Skala UI (110%)')).toBeVisible();
  // Pratinjau langsung; penyimpanan menyusul setelah jeda singkat. Tunggu tersimpan sebelum memuat ulang.
  await expect
    .poll(async () => {
      const r = await page.evaluate(() => window.gerak.invoke('settings:get', undefined));
      return r.ok ? r.data.appearance.uiScale : undefined;
    })
    .toBe(1.1);

  await page.reload();
  await page.getByRole('heading', { level: 1, name: 'Pengaturan' }).waitFor();
  await expect.poll(() => html('data-theme')).toBe('hc');
  await expect.poll(() => html('data-reduced-motion')).toBe('true');
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('17.6px');
  const saved = await page.evaluate(() => window.gerak.invoke('settings:get', undefined));
  expect(saved).toMatchObject({ ok: true, data: { appearance: { theme: 'high-contrast', uiScale: 1.1, reducedMotion: 'on' } } });

  // Kembalikan agar spek lain di berkas ini tidak terpengaruh.
  await page.getByRole('tab', { name: 'Tampilan & Aksesibilitas', exact: true }).click();
  await choose('Tema', 'Ikuti sistem');
  await expect.poll(() => html('data-theme')).toBeNull();
});

test('AC: API key bisa dihapus (dengan konfirmasi) dan formulir key baru muncul', async () => {
  const { page } = ctx;
  await page.getByRole('tab', { name: 'AI', exact: true }).click();
  await expect(page.getByText(/Terhubung: key tersimpan terenkripsi/)).toBeVisible();
  await page.getByRole('button', { name: 'Hapus key' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hapus', exact: true }).click();
  await expect(page.getByText('Key dihapus.')).toBeVisible();
  await expect(page.getByLabel('API key baru')).toBeVisible();
  expect(await page.evaluate(() => window.gerak.invoke('secrets:has', { ref: 'anthropic' }))).toEqual({ ok: true, data: false });
});

test('axe di Electron nyata (termasuk kontras): bagian AI dan Tampilan, 3 tema', async () => {
  const { page } = ctx;
  for (const section of ['AI', 'Tampilan & Aksesibilitas']) {
    await page.getByRole('tab', { name: section, exact: true }).click();
    for (const theme of ['dark', 'light', 'hc']) {
      await setTheme(page, theme);
      expect(await axeViolations(page), `${section} ${theme}`).toEqual([]);
    }
  }
});
