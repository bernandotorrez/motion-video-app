import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

test.describe('estimasi biaya (ai:estimateCost)', () => {
  let ctx: LaunchedApp;
  test.beforeAll(async () => {
    ctx = await launchApp();
  });
  test.afterAll(async () => {
    await ctx.app.close();
  });

  test('mengembalikan perkiraan dengan tanggal harga; mode Hemat lebih murah daripada Maksimal', async () => {
    const estimate = (quality: 'economy' | 'max') =>
      ctx.page.evaluate((q) => window.gerak.invoke('ai:estimateCost', { brief: 'Video pengenalan koperasi desa', durationSec: 30, quality: q }), quality);
    const cheap = await estimate('economy');
    const dear = await estimate('max');
    expect(cheap).toMatchObject({ ok: true, data: { approximate: true, priceUpdated: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), sceneCount: 5 } });
    if (!cheap.ok || !dear.ok) throw new Error('estimasi gagal');
    expect(cheap.data.idr!.expected).toBeLessThan(dear.data.idr!.expected);
  });

  test('masukan tidak valid ditolak dengan VALIDATION', async () => {
    const result = await ctx.page.evaluate(() =>
      // @ts-expect-error sengaja mengirim mode kualitas yang tidak ada
      window.gerak.invoke('ai:estimateCost', { brief: 'x', quality: 'gratis' }),
    );
    expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
  });
});
