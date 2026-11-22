import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

// PNG 1×1 piksel yang valid.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

let ctx: LaunchedApp;
test.beforeAll(async () => {
  const base = mkdtempSync(join(tmpdir(), 'gerak-e2e-assets-'));
  const root = join(base, 'proyek');
  mkdirSync(join(root, 'assets'), { recursive: true });
  writeFileSync(join(root, 'hello.txt'), 'halo dari proyek');
  writeFileSync(join(root, 'data.json'), '{"ok":true}');
  writeFileSync(join(root, 'assets', 'pixel.png'), PNG);
  writeFileSync(join(base, 'rahasia.txt'), 'di luar root proyek');
  ctx = await launchApp({ env: { GERAK_E2E_ASSET_ROOT: root } });
});
test.afterAll(async () => {
  await ctx.app.close();
});

const get = (url: string) =>
  ctx.page.evaluate(async (u) => {
    const r = await fetch(u);
    return { status: r.status, type: r.headers.get('content-type'), body: await r.text() };
  }, url);

test('berkas valid dilayani 200 dengan tipe MIME yang benar', async () => {
  const txt = await get('gerak-asset://e2e/hello.txt');
  expect(txt).toMatchObject({ status: 200, body: 'halo dari proyek' });
  expect(txt.type).toContain('text/plain');

  const json = await get('gerak-asset://e2e/data.json');
  expect(json.status).toBe(200);
  expect(json.type).toContain('application/json');

  const png = await ctx.page.evaluate(async () => {
    const r = await fetch('gerak-asset://e2e/assets/pixel.png');
    return { status: r.status, type: r.headers.get('content-type'), size: (await r.arrayBuffer()).byteLength };
  });
  expect(png).toMatchObject({ status: 200, type: 'image/png' });
  expect(png.size).toBeGreaterThan(50);
});

test('gambar bisa dimuat lewat <img> (lolos CSP img-src)', async () => {
  const size = await ctx.page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img.naturalWidth);
        img.onerror = () => reject(new Error('gagal memuat'));
        img.src = 'gerak-asset://e2e/assets/pixel.png';
      }),
  );
  expect(size).toBe(1);
});

test('path traversal ditolak 403 dan berkas di luar root tak pernah terbaca (AC T-012)', async () => {
  for (const url of [
    'gerak-asset://e2e/..%2frahasia.txt',
    'gerak-asset://e2e/assets/..%2f..%2frahasia.txt',
    'gerak-asset://e2e/assets%5c..%5c..%5crahasia.txt',
  ]) {
    const r = await get(url);
    expect(r.status, url).toBe(403);
    expect(r.body).not.toContain('di luar root proyek');
  }
  // Bentuk yang dinormalkan parser URL tetap tidak bisa membaca berkas di luar root.
  const normalized = await get('gerak-asset://e2e/../rahasia.txt');
  expect(normalized.body).not.toContain('di luar root proyek');
});

test('root tidak dikenal dan berkas tidak ada → 404', async () => {
  expect((await get('gerak-asset://lain/hello.txt')).status).toBe(404);
  expect((await get('gerak-asset://e2e/tidak-ada.png')).status).toBe(404);
});
