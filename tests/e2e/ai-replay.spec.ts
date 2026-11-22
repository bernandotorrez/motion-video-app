import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

/** Alur "uji key" tanpa key nyata maupun jaringan: respons berasal dari tests/fixtures/ai (AI_REPLAY=1). */
let ctx: LaunchedApp;
test.beforeAll(async () => {
  ctx = await launchApp({ env: { AI_REPLAY: '1', GERAK_E2E_FAKE_SECRETS: '1' } });
});
test.afterAll(async () => {
  await ctx.app.close();
});

const setKey = (key: string) => ctx.page.evaluate((k) => window.gerak.invoke('secrets:set', { ref: 'anthropic', key: k }), key);
const testKey = () => ctx.page.evaluate(() => window.gerak.invoke('secrets:test', { ref: 'anthropic' }));

test('key valid → ok (fixture default), tanpa menyentuh jaringan', async () => {
  await setKey('replay-valid-0123456789');
  expect(await testKey()).toEqual({ ok: true, data: { ok: true } });
});

test('key tidak valid → alasan i18n invalidKey (fixture varian invalid)', async () => {
  await setKey('replay-invalid-0123456789');
  expect(await testKey()).toEqual({ ok: true, data: { ok: false, reason: 'error.secrets.invalidKey' } });
});

test('varian tanpa fixture → gagal uji yang jelas, bukan panggilan jaringan nyata', async () => {
  await setKey('replay-tidakada-0123456789');
  expect(await testKey()).toEqual({ ok: true, data: { ok: false, reason: 'error.secrets.testFailed' } });
});
