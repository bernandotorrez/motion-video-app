import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

let ctx: LaunchedApp;
test.beforeAll(async () => {
  ctx = await launchApp();
});
test.afterAll(async () => {
  await ctx.app.close();
});

test('window.gerak hanya mengekspos platform, invoke, dan on', async () => {
  const keys = await ctx.page.evaluate(() => Object.keys(window.gerak).sort());
  expect(keys).toEqual(['invoke', 'on', 'platform']);
});

test('app:ping berjalan end-to-end renderer → main → renderer', async () => {
  const result = await ctx.page.evaluate(() => window.gerak.invoke('app:ping', { message: 'halo' }));
  expect(result).toMatchObject({ ok: true, data: { pong: 'pong: halo' } });
  expect(result.ok && result.data.appVersion).toMatch(/^\d+\.\d+\.\d+/);
});

test('input tidak valid ditolak dengan AppError VALIDATION', async () => {
  const result = await ctx.page.evaluate(() =>
    // @ts-expect-error sengaja mengirim input salah untuk menguji validasi di main
    window.gerak.invoke('app:ping', {}),
  );
  expect(result).toMatchObject({
    ok: false,
    error: { code: 'VALIDATION', userMessage: 'error.ipc.validation' },
  });
});

test('channel yang tidak terdaftar ditolak di preload', async () => {
  const result = await ctx.page.evaluate(() =>
    // @ts-expect-error channel tidak ada di kontrak
    window.gerak.invoke('fs:readFile', { path: '/etc/passwd' }),
  );
  expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION', userMessage: 'error.ipc.unknownChannel' } });
});

test('event job:* dari main sampai ke renderer; event tak dikenal diabaikan', async () => {
  await ctx.page.evaluate(() => {
    const w = window as unknown as { __events: unknown[] };
    w.__events = [];
    window.gerak.on('job:progress', (p) => w.__events.push(p));
    // @ts-expect-error nama event tidak ada di kontrak
    window.gerak.on('app:rahasia', (p) => w.__events.push(p));
  });
  await ctx.app.evaluate(({ BrowserWindow }) => {
    const wc = BrowserWindow.getAllWindows()[0]!.webContents;
    wc.send('gerak:event:job:progress', { jobId: 'j1', stage: 'plan', pct: 25 });
    wc.send('gerak:event:app:rahasia', { bocor: true });
  });
  await expect
    .poll(() => ctx.page.evaluate(() => (window as unknown as { __events: unknown[] }).__events))
    .toEqual([{ jobId: 'j1', stage: 'plan', pct: 25 }]);
});
