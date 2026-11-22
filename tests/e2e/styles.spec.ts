import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

let ctx: LaunchedApp;
test.beforeAll(async () => {
  ctx = await launchApp();
});
test.afterAll(async () => {
  await ctx.app.close();
});

test('tidak ada permintaan jaringan: semua font dan aset dimuat dari file lokal', async () => {
  const requests: string[] = [];
  ctx.page.on('request', (r) => requests.push(r.url()));
  await ctx.page.reload();
  await ctx.page.evaluate(() => document.fonts.ready);
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.filter((u) => !u.startsWith('file://'))).toEqual([]);
});

test('font Plus Jakarta Sans, Baloo 2, dan Kalam terpasang dari bundel lokal', async () => {
  const loaded = await ctx.page.evaluate(async () => {
    const faces = await Promise.all([
      document.fonts.load('500 16px "Plus Jakarta Sans"'),
      document.fonts.load('800 16px "Baloo 2"'),
      document.fonts.load('700 16px "Kalam"'),
    ]);
    return faces.map((f) => f.length > 0);
  });
  expect(loaded).toEqual([true, true, true]);
  const h1Font = await ctx.page.evaluate(() => getComputedStyle(document.querySelector('h1')!).fontFamily);
  expect(h1Font).toContain('Baloo 2');
});

test('tema mengganti warna kanvas lewat atribut data-theme', async () => {
  const bg = async (theme: string) => {
    await ctx.page.evaluate((t) => (document.documentElement.dataset['theme'] = t), theme);
    return ctx.page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  };
  expect(await bg('dark')).toBe('rgb(12, 42, 51)');
  expect(await bg('light')).toBe('rgb(255, 246, 234)');
  expect(await bg('hc')).toBe('rgb(0, 0, 0)');
});

for (const theme of ['dark', 'light', 'hc'] as const) {
  test(`fokus keyboard terlihat di tema ${theme}`, async () => {
    const result = await ctx.page.evaluate(async (t) => {
      document.documentElement.dataset['theme'] = t;
      document.body.insertAdjacentHTML('beforeend', '<button id="uji-fokus" type="button">Uji fokus</button>');
      return t;
    }, theme);
    expect(result).toBe(theme);
    // Skip link dan rail ada di depan; Tab sampai tombol uji (maks. 30 langkah).
    for (let i = 0; i < 30; i++) {
      await ctx.page.keyboard.press('Tab');
      if (await ctx.page.evaluate(() => document.activeElement?.id === 'uji-fokus')) break;
    }
    const info = await ctx.page.evaluate(() => {
      const el = document.getElementById('uji-fokus')!;
      const probe = document.createElement('span');
      probe.style.color = 'var(--color-focus)';
      document.body.append(probe);
      const expected = getComputedStyle(probe).color;
      probe.remove();
      const s = getComputedStyle(el);
      const out = {
        focused: document.activeElement === el,
        style: s.outlineStyle,
        width: s.outlineWidth,
        color: s.outlineColor,
        expected,
      };
      el.remove();
      return out;
    });
    expect(info.focused).toBe(true);
    expect(info.style).toBe('solid');
    expect(info.width).toBe('2px');
    expect(info.color).toBe(info.expected);
  });
}

test('kontrol aktif berkursor pointer dan yang nonaktif not-allowed', async () => {
  const cursors = await ctx.page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div id="uji"><button type="button">Aktif</button><button type="button" disabled>Mati</button></div>',
    );
    const [on, off] = Array.from(document.querySelectorAll('#uji button'));
    const out = [getComputedStyle(on!).cursor, getComputedStyle(off!).cursor];
    document.getElementById('uji')!.remove();
    return out;
  });
  expect(cursors).toEqual(['pointer', 'not-allowed']);
});

test('pengaturan Kurangi gerak mematikan transisi', async () => {
  const duration = await ctx.page.evaluate(() => {
    document.documentElement.dataset['reducedMotion'] = 'true';
    document.body.insertAdjacentHTML('beforeend', '<div id="uji-gerak" style="transition: opacity 2s"></div>');
    const d = parseFloat(getComputedStyle(document.getElementById('uji-gerak')!).transitionDuration);
    document.getElementById('uji-gerak')!.remove();
    delete document.documentElement.dataset['reducedMotion'];
    return d;
  });
  expect(duration).toBeLessThan(0.001);
});
