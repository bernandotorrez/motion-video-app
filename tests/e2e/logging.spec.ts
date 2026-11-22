import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

let ctx: LaunchedApp;
test.beforeAll(async () => {
  ctx = await launchApp();
});
test.afterAll(async () => {
  await ctx.app.close();
});

const readLog = () => {
  try {
    return readFileSync(join(ctx.userData, 'logs', 'main.log'), 'utf8');
  } catch {
    return '';
  }
};

test('log berkas dibuat dan memuat peristiwa startup', async () => {
  await expect.poll(readLog).toContain('Gerak Studio dimulai');
});

test('error dari renderer dicatat, dan key rahasia tersimpan sebagai [REDACTED] (AC T-010)', async () => {
  const result = await ctx.page.evaluate(() =>
    window.gerak.invoke('log:report', {
      level: 'error',
      message: 'Panggilan gagal: header x-api-key: sk-ant-abc123xyz456 ditolak',
      stack: 'Error: gagal\n  at Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
      source: 'uji-e2e',
    }),
  );
  expect(result.ok).toBe(true);

  await expect.poll(readLog).toContain('Panggilan gagal');
  const log = readLog();
  expect(log).toContain('[REDACTED]');
  expect(log).not.toContain('sk-ant-abc123xyz456');
  expect(log).not.toContain('eyJhbGciOiJIUzI1NiJ9');
});

test('error tak tertangani di renderer diteruskan ke log main', async () => {
  await ctx.page.evaluate(() => {
    setTimeout(() => {
      throw new Error('kesalahan-uji-tak-tertangani');
    }, 0);
  });
  await expect.poll(readLog).toContain('kesalahan-uji-tak-tertangani');
});
