import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

let ctx: LaunchedApp;
test.beforeAll(async () => {
  ctx = await launchApp();
  // Jangan pernah membuka browser sungguhan saat tes: catat panggilan shell.openExternal.
  await ctx.app.evaluate(({ shell }) => {
    const opened: string[] = [];
    (globalThis as unknown as { __opened: string[] }).__opened = opened;
    shell.openExternal = (url: string) => {
      opened.push(url);
      return Promise.resolve();
    };
  });
});
test.afterAll(async () => {
  await ctx.app.close();
});

const openedUrls = () =>
  ctx.app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened);

test('renderer terisolasi: tanpa require/process dan tanpa ipcRenderer mentah', async () => {
  const globals = await ctx.page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    return {
      require: typeof w['require'],
      process: typeof w['process'],
      module: typeof w['module'],
      ipcRenderer: typeof w['ipcRenderer'],
      gerak: typeof w['gerak'],
    };
  });
  expect(globals).toEqual({
    require: 'undefined',
    process: 'undefined',
    module: 'undefined',
    ipcRenderer: 'undefined',
    gerak: 'object',
  });
});

test('CSP aktif dan renderer tidak bisa memanggil jaringan eksternal', async () => {
  const csp = await ctx.page.evaluate(
    () => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '',
  );
  expect(csp).toContain("script-src 'self';");
  expect(csp).toContain("object-src 'none'");

  // Bukti bahwa CSP-lah yang memblokir (bukan sekadar tidak ada jaringan): browser harus
  // memancarkan event pelanggaran untuk directive connect-src.
  const violated = await ctx.page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener('securitypolicyviolation', (e) => resolve(e.violatedDirective), {
          once: true,
        });
        fetch('https://example.com/').catch(() => undefined);
        setTimeout(() => resolve('tidak-ada-pelanggaran-csp'), 3000);
      }),
  );
  expect(violated).toContain('connect-src');
});

test('navigasi keluar dari aplikasi diblokir', async () => {
  const before = ctx.page.url();
  await ctx.page.evaluate(() => {
    location.href = 'https://example.com/';
  });
  await ctx.page.waitForTimeout(500);
  expect(ctx.page.url()).toBe(before);
});

test('window.open ditolak; hanya https yang diteruskan ke browser sistem', async () => {
  const windowsBefore = ctx.app.windows().length;
  await ctx.page.evaluate(() => {
    window.open('https://contoh.id/halaman');
    window.open('http://contoh.id/tidak-aman');
    window.open('file:///etc/passwd');
  });
  await ctx.page.waitForTimeout(500);
  expect(ctx.app.windows().length).toBe(windowsBefore);
  expect(await openedUrls()).toEqual(['https://contoh.id/halaman']);
});

test('semua izin perangkat ditolak secara default', async () => {
  const granted = await ctx.page.evaluate(async () => {
    const results: Record<string, string> = {};
    for (const name of ['geolocation', 'notifications', 'camera', 'microphone'] as const) {
      try {
        const status = await navigator.permissions.query({ name: name as PermissionName });
        results[name] = status.state;
      } catch {
        results[name] = 'unsupported';
      }
    }
    return results;
  });
  for (const state of Object.values(granted)) expect(state).not.toBe('granted');
});
