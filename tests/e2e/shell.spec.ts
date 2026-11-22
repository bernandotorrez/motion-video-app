import { expect, test } from '@playwright/test';
import { axeViolations, setTheme } from './helpers/axe';
import { launchApp, type LaunchedApp } from './helpers/launch';

/** Kerangka aplikasi di Electron nyata: navigasi keyboard, judul jendela, hash router di `file://`, dan axe dengan kontras. */
let ctx: LaunchedApp;
test.beforeAll(async () => {
  ctx = await launchApp({ args: ['--lang=id'] });
  await ctx.page.getByRole('navigation', { name: 'Navigasi utama' }).waitFor();
});
test.afterAll(async () => {
  await ctx.app.close();
});

const windowTitle = async () => (await ctx.app.browserWindow(ctx.page)).evaluate((w) => w.getTitle());

test('landmark: banner, navigasi bernama, main; skip link muncul saat fokus', async () => {
  const { page } = ctx;
  await expect(page.getByRole('banner')).toHaveCount(1);
  await expect(page.getByRole('main')).toHaveCount(1);
  await page.reload();
  await page.getByRole('navigation', { name: 'Navigasi utama' }).waitFor();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Lewati ke konten utama' });
  await expect(skip).toBeFocused();
  // Tampil saat fokus: kotaknya punya ukuran nyata (bukan sr-only 1×1).
  const box = await skip.boundingBox();
  expect(box!.width).toBeGreaterThan(40);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('navigasi keyboard: Tab ke link rail + Enter; aria-current, h1 terfokus, judul jendela mengikuti layar', async () => {
  const { page } = ctx;
  await page.reload();
  await page.getByRole('navigation', { name: 'Navigasi utama' }).waitFor();
  await page.keyboard.press('Tab'); // skip link
  await page.keyboard.press('Tab'); // Beranda
  await page.keyboard.press('Tab'); // Proyek
  await expect(page.getByRole('link', { name: 'Proyek' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Proyek' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Proyek' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Beranda' })).not.toHaveAttribute('aria-current', 'page');
  await expect.poll(windowTitle).toBe('Proyek · Gerak Studio');
  await expect(page.getByRole('status').filter({ hasText: 'Membuka Proyek' })).toHaveCount(1);
});

test('hash router bertahan setelah muat ulang di file:// dan alamat tak dikenal → halaman tidak ditemukan', async () => {
  const { page } = ctx;
  await page.evaluate(() => {
    location.hash = '#/themes';
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Tema' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Tema' })).toBeVisible();
  await expect.poll(windowTitle).toBe('Tema · Gerak Studio');
  await page.evaluate(() => {
    location.hash = '#/tidak-ada';
  });
  await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeVisible();
  await page.getByRole('link', { name: 'Kembali ke Beranda' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mau bikin video apa hari ini?' })).toBeVisible();
});

test('rail ciut tersimpan antar muat ulang dan nama link tetap terbaca', async () => {
  const { page } = ctx;
  await page.getByRole('button', { name: 'Ciutkan navigasi' }).click();
  await expect(page.getByRole('button', { name: 'Bentangkan navigasi' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Bentangkan navigasi' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pengaturan' })).toBeVisible();
  await page.getByRole('button', { name: 'Bentangkan navigasi' }).click();
});

for (const theme of ['dark', 'light', 'hc'] as const) {
  for (const hash of ['#/', '#/settings', '#/tidak-ada']) {
    test(`axe di Electron nyata, tema ${theme}, ${hash}: tanpa pelanggaran (termasuk kontras)`, async () => {
      const { page } = ctx;
      await page.evaluate((h) => {
        location.hash = h;
      }, hash);
      await setTheme(page, theme);
      await page.getByRole('main').waitFor();
      expect(await axeViolations(page)).toEqual([]);
    });
  }
}
