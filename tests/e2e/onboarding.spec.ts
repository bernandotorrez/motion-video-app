import { expect, test } from '@playwright/test';
import { axeViolations, setTheme } from './helpers/axe';
import { launchApp, type LaunchedApp } from './helpers/launch';

/** Onboarding di Electron nyata dengan AI_REPLAY (fixture uji key: `tests/fixtures/ai/anthropic/_`), tanpa jaringan dan key sungguhan. */
async function launchFresh(): Promise<LaunchedApp> {
  const ctx = await launchApp({ onboarded: false, args: ['--lang=id'], env: { AI_REPLAY: '1', GERAK_E2E_FAKE_SECRETS: '1' } });
  await ctx.page.getByRole('heading', { level: 1 }).first().waitFor();
  return ctx;
}
const hasKey = (ctx: LaunchedApp) => ctx.page.evaluate(() => window.gerak.invoke('secrets:has', { ref: 'anthropic' }));

async function toStep2(ctx: LaunchedApp) {
  await expect(ctx.page.getByRole('heading', { level: 1, name: 'Selamat datang di Gerak Studio' })).toBeVisible();
  await expect(ctx.page.getByText('Langkah 1 dari 4')).toBeVisible();
  await ctx.page.getByRole('button', { name: 'Lanjut' }).click();
  await expect(ctx.page.getByRole('heading', { level: 1, name: 'Hubungkan AI' })).toBeFocused();
}

test('pengguna baru langsung masuk onboarding (tanpa rail); key VALID → langkah suara → mulai → Beranda dan onboarding tidak muncul lagi', async () => {
  const ctx = await launchFresh();
  try {
    await expect(ctx.page.getByRole('navigation', { name: 'Navigasi utama' })).toHaveCount(0);
    await toStep2(ctx);
    await ctx.page.getByLabel('API key Claude').fill('replay-valid-0123456789');
    await ctx.page.keyboard.press('Enter');
    await expect(ctx.page.getByText('Terhubung ke Claude. Key tersimpan aman di perangkat ini.')).toBeVisible();
    expect(await hasKey(ctx)).toEqual({ ok: true, data: true });
    await ctx.page.getByRole('button', { name: 'Lanjut' }).click();
    await expect(ctx.page.getByRole('heading', { level: 1, name: 'Suara (opsional)' })).toBeVisible();
    await ctx.page.getByRole('button', { name: 'Lewati untuk sekarang' }).click();
    await expect(ctx.page.getByRole('heading', { level: 1, name: 'Siap membuat video pertama' })).toBeVisible();
    await ctx.page.getByRole('button', { name: 'Mulai membuat video' }).click();
    await expect(ctx.page.getByRole('heading', { level: 1, name: 'Mau bikin video apa hari ini?' })).toBeVisible();
    await expect(ctx.page.getByRole('navigation', { name: 'Navigasi utama' })).toBeVisible();
    const settings = await ctx.page.evaluate(() => window.gerak.invoke('settings:get', undefined));
    expect(settings).toMatchObject({ ok: true, data: { onboardingCompleted: true } });
    // Muat ulang: langsung Beranda.
    await ctx.page.reload();
    await expect(ctx.page.getByRole('heading', { level: 1, name: 'Mau bikin video apa hari ini?' })).toBeVisible();
  } finally {
    await ctx.app.close();
  }
});

test('key TIDAK valid → pesan jelas, tetap di langkah 2, key tidak tersimpan; bisa memperbaiki dan lanjut', async () => {
  const ctx = await launchFresh();
  try {
    await toStep2(ctx);
    await ctx.page.getByLabel('API key Claude').fill('replay-invalid-0123456789');
    await ctx.page.getByRole('button', { name: 'Uji & simpan' }).click();
    await expect(ctx.page.getByRole('alert')).toContainText('Key ditolak oleh penyedia.');
    await expect(ctx.page.getByText('Langkah 2 dari 4')).toBeVisible();
    await expect(ctx.page.getByRole('heading', { level: 1, name: 'Hubungkan AI' })).toBeVisible();
    await expect.poll(async () => hasKey(ctx)).toEqual({ ok: true, data: false });
    // Perbaiki key → berhasil.
    await ctx.page.getByLabel('API key Claude').fill('replay-valid-0123456789');
    await ctx.page.getByRole('button', { name: 'Uji & simpan' }).click();
    await expect(ctx.page.getByText(/Terhubung ke Claude/)).toBeVisible();
  } finally {
    await ctx.app.close();
  }
});

test('varian tanpa fixture (mis. jaringan mati) → pesan "tidak dapat diuji", tetap di langkah 2', async () => {
  const ctx = await launchFresh();
  try {
    await toStep2(ctx);
    await ctx.page.getByLabel('API key Claude').fill('replay-tidakada-0123456789');
    await ctx.page.getByRole('button', { name: 'Uji & simpan' }).click();
    await expect(ctx.page.getByRole('alert')).toContainText('Key tidak dapat diuji');
    await expect(ctx.page.getByText('Langkah 2 dari 4')).toBeVisible();
  } finally {
    await ctx.app.close();
  }
});

test('axe di Electron nyata untuk tiap langkah dan tiap tema (termasuk kontras)', async () => {
  const ctx = await launchFresh();
  try {
    for (const theme of ['dark', 'light', 'hc']) {
      await setTheme(ctx.page, theme);
      expect(await axeViolations(ctx.page), `langkah 1 ${theme}`).toEqual([]);
    }
    await toStep2(ctx);
    await ctx.page.getByLabel('API key Claude').fill('replay-invalid-0123456789');
    await ctx.page.getByRole('button', { name: 'Uji & simpan' }).click();
    await ctx.page.getByRole('alert').getByText('Key ditolak oleh penyedia.').waitFor();
    for (const theme of ['dark', 'light', 'hc']) {
      await setTheme(ctx.page, theme);
      expect(await axeViolations(ctx.page), `langkah 2 (galat) ${theme}`).toEqual([]);
    }
  } finally {
    await ctx.app.close();
  }
});
