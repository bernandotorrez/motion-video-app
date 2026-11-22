import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { axeViolations, setTheme } from './helpers/axe';
import { launchApp, type LaunchedApp } from './helpers/launch';

/** Pustaka proyek di Electron nyata: data sungguhan lewat IPC, virtualisasi, undo hapus. */
let ctx: LaunchedApp;
test.beforeAll(async () => {
  ctx = await launchApp({ args: ['--lang=id'] });
  const { page } = ctx;
  await page.evaluate((d) => window.gerak.invoke('settings:set', { projectsDir: d }), join(ctx.userData, 'Proyek'));
  // 150 proyek sungguhan (judul bernomor) agar virtualisasi terbukti pada data nyata.
  await page.evaluate(async () => {
    const make = (n: number) => window.gerak.invoke('project:create', { title: `Uji ${String(n).padStart(3, '0')}`, aspect: n % 2 ? '9:16' : '16:9', themeId: 'flat-2d' });
    for (let start = 1; start <= 150; start += 15) await Promise.all(Array.from({ length: 15 }, (_, i) => make(start + i)));
  });
  await page.evaluate(() => {
    location.hash = '#/projects';
  });
  await page.getByRole('heading', { level: 1, name: 'Proyek' }).waitFor();
  await page.getByText('150 proyek').waitFor();
});
test.afterAll(async () => {
  await ctx.app.close();
});

const rendered = () => ctx.page.getByRole('region', { name: 'Daftar proyek' }).getByRole('listitem').count();

test('AC: 150 proyek nyata — hanya sebagian kecil dirender, daftar menggulir ke ujung, jumlah tetap diumumkan', async () => {
  expect(await rendered()).toBeGreaterThan(0);
  expect(await rendered()).toBeLessThan(60);
  const scroller = ctx.page.getByTestId('project-scroller');
  const scrolled = await scroller.evaluate(async (el) => {
    el.scrollTop = el.scrollHeight;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return el.scrollTop;
  });
  expect(scrolled).toBeGreaterThan(0);
  await expect(ctx.page.getByRole('region', { name: 'Daftar proyek' }).getByRole('listitem').last()).toHaveAttribute('aria-posinset', '150');
  expect(await rendered()).toBeLessThan(60);
  await scroller.evaluate((el) => (el.scrollTop = 0));
});

test('cari menyaring; rasio menyaring; tampilan daftar bertahan setelah muat ulang', async () => {
  const { page } = ctx;
  await page.getByLabel('Cari proyek').fill('Uji 042');
  await expect(page.getByText('1 proyek')).toBeVisible();
  await page.getByLabel('Cari proyek').fill('');
  await page.getByRole('button', { name: /Rasio/ }).click();
  await page.getByRole('option', { name: '16:9' }).click();
  await expect(page.getByText('75 proyek')).toBeVisible();
  await page.getByRole('button', { name: /Rasio/ }).click();
  await page.getByRole('option', { name: 'Semua rasio' }).click();
  await page.getByRole('radio', { name: 'Daftar' }).click();
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Daftar' })).toBeChecked();
});

test('AC: hapus → kartu hilang, toast dengan Batalkan; Batalkan mengembalikan; menutup toast menghapus sungguhan', async () => {
  const { page } = ctx;
  await page.getByLabel('Cari proyek').fill('Uji 007');
  await expect(page.getByText('1 proyek')).toBeVisible();
  await page.getByRole('button', { name: 'Aksi proyek Uji 007' }).click();
  await page.getByRole('menuitem', { name: 'Hapus' }).click();
  await expect(page.getByText('Proyek “Uji 007” dihapus')).toBeVisible();
  await expect(page.getByText('Tidak ada yang cocok')).toBeVisible();
  await page.getByRole('button', { name: 'Batalkan' }).click();
  await expect(page.getByText('1 proyek')).toBeVisible();
  expect(await page.evaluate(async () => ((await window.gerak.invoke('project:list', {})) as { ok: true; data: unknown[] }).data.length)).toBe(150);

  await page.getByRole('button', { name: 'Aksi proyek Uji 007' }).click();
  await page.getByRole('menuitem', { name: 'Hapus' }).click();
  await page.getByRole('button', { name: 'Tutup notifikasi' }).click();
  await expect.poll(() => page.evaluate(async () => ((await window.gerak.invoke('project:list', {})) as { ok: true; data: unknown[] }).data.length)).toBe(149);
  await page.getByLabel('Cari proyek').fill('');
  await expect(page.getByText('149 proyek')).toBeVisible();
});

test('axe di Electron nyata (termasuk kontras) di 3 tema', async () => {
  for (const theme of ['dark', 'light', 'hc']) {
    await setTheme(ctx.page, theme);
    expect(await axeViolations(ctx.page), theme).toEqual([]);
  }
});
