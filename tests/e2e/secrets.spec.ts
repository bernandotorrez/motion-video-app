import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

const KEY = 'sk-ant-api03-RAHASIA-E2E-1234567890';
let ctx: LaunchedApp;
test.beforeAll(async () => {
  // Cipher uji (bukan Keychain OS) agar E2E tidak memunculkan dialog akses Keychain.
  ctx = await launchApp({ env: { GERAK_E2E_FAKE_SECRETS: '1' } });
});
test.afterAll(async () => {
  await ctx.app.close();
});

test('simpan key → has true, file terenkripsi tanpa plaintext', async () => {
  expect(await ctx.page.evaluate(() => window.gerak.invoke('secrets:has', { ref: 'anthropic' }))).toMatchObject({ ok: true, data: false });
  const set = await ctx.page.evaluate((k) => window.gerak.invoke('secrets:set', { ref: 'anthropic', key: `  ${k}\n` }), KEY);
  expect(set).toEqual({ ok: true, data: { ok: true } });
  expect(await ctx.page.evaluate(() => window.gerak.invoke('secrets:has', { ref: 'anthropic' }))).toMatchObject({ ok: true, data: true });
  const raw = readFileSync(join(ctx.userData, 'secrets.bin')).toString('latin1');
  expect(raw).not.toContain('RAHASIA');
  expect(raw).not.toContain('sk-ant');
});

test('tidak ada respons channel mana pun, maupun log/settings, yang memuat key', async () => {
  const responses = await ctx.page.evaluate(async () => {
    const calls = [
      window.gerak.invoke('settings:get', undefined),
      window.gerak.invoke('secrets:status', undefined),
      window.gerak.invoke('secrets:has', { ref: 'anthropic' }),
      window.gerak.invoke('secrets:test', { ref: 'elevenlabs' }),
      // @ts-expect-error channel pembaca key memang tidak ada
      window.gerak.invoke('secrets:get', { ref: 'anthropic' }),
    ];
    return JSON.stringify(await Promise.all(calls));
  });
  expect(responses).not.toContain('RAHASIA');
  expect(responses).toContain('unknownChannel');
  const files = readdirSync(ctx.userData).filter((f) => f === 'settings.json');
  for (const f of files) expect(readFileSync(join(ctx.userData, f), 'utf8')).not.toContain('RAHASIA');
});

test('secrets:test memvalidasi key dan profil tidak ditemukan memberi alasan jelas (tanpa membocorkan key)', async () => {
  await ctx.page.evaluate((k) => window.gerak.invoke('secrets:set', { ref: 'elevenlabs', key: k }), KEY);
  const r = await ctx.page.evaluate(() => window.gerak.invoke('secrets:test', { ref: 'elevenlabs' }));
  expect(r).toEqual({ ok: true, data: { ok: false, reason: 'error.secrets.invalidKey' } });
  await ctx.page.evaluate(() => window.gerak.invoke('secrets:delete', { ref: 'elevenlabs' }));

  await ctx.page.evaluate((k) => window.gerak.invoke('secrets:set', { ref: 'profile:missing', key: k }), KEY);
  const p = await ctx.page.evaluate(() => window.gerak.invoke('secrets:test', { ref: 'profile:missing' }));
  expect(p).toEqual({ ok: true, data: { ok: false, reason: 'error.ai.profileMissing' } });
  await ctx.page.evaluate(() => window.gerak.invoke('secrets:delete', { ref: 'profile:missing' }));
});

test('secrets:test untuk key yang belum ada → AUTH_INVALID; key pendek ditolak validasi', async () => {
  expect(await ctx.page.evaluate(() => window.gerak.invoke('secrets:test', { ref: 'google' }))).toMatchObject({ ok: false, error: { code: 'AUTH_INVALID' } });
  expect(await ctx.page.evaluate(() => window.gerak.invoke('secrets:set', { ref: 'google', key: 'pendek' }))).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
});

test('hapus key → has false', async () => {
  await ctx.page.evaluate(() => window.gerak.invoke('secrets:delete', { ref: 'anthropic' }));
  expect(await ctx.page.evaluate(() => window.gerak.invoke('secrets:has', { ref: 'anthropic' }))).toMatchObject({ ok: true, data: false });
});

test('key tidak muncul di berkas log aplikasi', async () => {
  await ctx.page.evaluate((k) => window.gerak.invoke('secrets:set', { ref: 'profile:x', key: k }), KEY);
  const logsDir = join(ctx.userData, 'logs');
  const logs = readdirSync(logsDir).map((f) => readFileSync(join(logsDir, f), 'utf8')).join('\n');
  expect(logs).not.toContain('RAHASIA');
});
