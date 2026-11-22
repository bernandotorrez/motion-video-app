import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

test.describe('settings normal', () => {
  let ctx: LaunchedApp;
  test.beforeAll(async () => {
    ctx = await launchApp();
  });
  test.afterAll(async () => {
    await ctx.app.close();
  });

  test('settings:get mengembalikan default dan berkas dibuat di userData', async () => {
    const result = await ctx.page.evaluate(() => window.gerak.invoke('settings:get', undefined));
    expect(result).toMatchObject({ ok: true, data: { locale: 'id', telemetry: { enabled: false }, appearance: { theme: 'system' } } });
    expect(existsSync(join(ctx.userData, 'settings.json'))).toBe(true);
  });

  test('settings:set menggabung, menyimpan ke disk, dan menyiarkan settings:changed', async () => {
    await ctx.page.evaluate(() => {
      const w = window as unknown as { __changed: unknown[] };
      w.__changed = [];
      window.gerak.on('settings:changed', (s) => w.__changed.push(s));
    });
    const result = await ctx.page.evaluate(() => window.gerak.invoke('settings:set', { appearance: { theme: 'dark' }, locale: 'en' }));
    expect(result).toMatchObject({ ok: true, data: { locale: 'en', appearance: { theme: 'dark', uiScale: 1 } } });
    const onDisk = JSON.parse(readFileSync(join(ctx.userData, 'settings.json'), 'utf8')) as { locale: string };
    expect(onDisk.locale).toBe('en');
    await expect.poll(() => ctx.page.evaluate(() => (window as unknown as { __changed: unknown[] }).__changed.length)).toBe(1);
  });

  test('patch tidak valid ditolak dengan VALIDATION dan berkas tidak berubah', async () => {
    const before = readFileSync(join(ctx.userData, 'settings.json'), 'utf8');
    const result = await ctx.page.evaluate(() =>
      // @ts-expect-error sengaja mengirim telemetri aktif untuk menguji bahwa main menolaknya
      window.gerak.invoke('settings:set', { telemetry: { enabled: true } }),
    );
    expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
    expect(readFileSync(join(ctx.userData, 'settings.json'), 'utf8')).toBe(before);
  });

  test('penyedia kustom dengan http:// ke host publik ditolak', async () => {
    const profile = { id: 'x', name: 'X', protocol: 'openai-chat', baseUrl: 'http://openrouter.ai/api/v1', models: { plan: 'm', scene: 'm', edit: 'm', light: 'm' } } as const;
    const result = await ctx.page.evaluate((p) => window.gerak.invoke('settings:set', { ai: { profiles: [p] } }), profile);
    expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
  });

  test('tidak ada pemberitahuan reset pada berkas yang sehat', async () => {
    const result = await ctx.page.evaluate(() => window.gerak.invoke('settings:takeResetNotice', undefined));
    expect(result).toMatchObject({ ok: true, data: { reset: false } });
  });
});

test.describe('berkas settings rusak', () => {
  let ctx: LaunchedApp;
  const corrupt = '{ "locale": "en", ';
  test.beforeAll(async () => {
    ctx = await launchApp({ prepareUserData: (dir) => writeFileSync(join(dir, 'settings.json'), corrupt) });
  });
  test.afterAll(async () => {
    await ctx.app.close();
  });

  test('dicadangkan, default dipakai, dan pemberitahuan reset muncul tepat sekali', async () => {
    const backup = readdirSync(ctx.userData).find((f) => f.startsWith('settings.rusak-'));
    expect(backup).toBeDefined();
    expect(readFileSync(join(ctx.userData, backup!), 'utf8')).toBe(corrupt);
    const settings = await ctx.page.evaluate(() => window.gerak.invoke('settings:get', undefined));
    expect(settings).toMatchObject({ ok: true, data: { locale: 'id' } });
    const first = await ctx.page.evaluate(() => window.gerak.invoke('settings:takeResetNotice', undefined));
    const second = await ctx.page.evaluate(() => window.gerak.invoke('settings:takeResetNotice', undefined));
    expect(first).toMatchObject({ ok: true, data: { reset: true } });
    expect(second).toMatchObject({ ok: true, data: { reset: false } });
  });
});
