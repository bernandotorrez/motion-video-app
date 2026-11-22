import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

let ctx: LaunchedApp;
test.beforeAll(async () => {
  ctx = await launchApp({ args: ['--lang=id'] });
});
test.afterAll(async () => {
  await ctx.app.close();
});

test('jendela utama terbuka dengan judul dan ukuran yang benar', async () => {
  const win = await ctx.app.browserWindow(ctx.page);
  const info = await win.evaluate((w) => ({
    size: w.getSize(),
    min: w.getMinimumSize(),
  }));
  expect(info.size).toEqual([1280, 800]);
  expect(info.min).toEqual([960, 640]);
  // Judul jendela mengikuti layar (T-057): Beranda saat pertama dibuka (efek judul berjalan setelah render pertama).
  await expect.poll(() => win.evaluate((w) => w.getTitle())).toBe('Beranda · Gerak Studio');
  // Jendela baru tampil setelah event ready-to-show (menghindari kilatan putih), jadi tunggu.
  await expect.poll(() => win.evaluate((w) => w.isVisible())).toBe(true);
  await expect(ctx.page.getByRole('heading', { level: 1, name: 'Mau bikin video apa hari ini?' })).toBeVisible();
});
