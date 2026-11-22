import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

/**
 * Jendela offscreen render (T-087) di Electron nyata. `createRenderWindow` dipanggil langsung di proses main lewat hook
 * uji (`GERAK_E2E_TEST_HOOKS=1`); frame diringkas di main (ukuran, hash, piksel non-hitam) agar bitmap 8 MB tak melintasi IPC.
 */
let ctx: LaunchedApp;
const doc = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'spec-v1.json'), 'utf8')) as unknown;

interface FrameSummary {
  width: number;
  height: number;
  bytes: number;
  hash: number;
  nonBlack: number;
}

test.beforeAll(async () => {
  ctx = await launchApp({ args: ['--lang=id'], env: { GERAK_E2E_TEST_HOOKS: '1' } });
});
test.afterAll(async () => {
  await ctx.app.close();
});

/** Menggambar `frames` pada ukuran `size` dan meringkas tiap bitmap (dihitung di main). */
const render = (size: { width: number; height: number }, frames: number[], document: unknown = doc) =>
  ctx.app.evaluate(
    async (_electron, args) => {
      const hook = (globalThis as unknown as { __gerakTest: { createRenderWindow(o: { width: number; height: number }): Promise<{ load(d: unknown): Promise<void>; seek(f: number): Promise<void>; capture(): Promise<{ width: number; height: number; bitmap: Buffer }>; dispose(): void }> } }).__gerakTest;
      const w = await hook.createRenderWindow(args.size);
      try {
        await w.load(args.doc);
        const out: { width: number; height: number; bytes: number; hash: number; nonBlack: number }[] = [];
        for (const f of args.frames) {
          await w.seek(f);
          const shot = await w.capture();
          let hash = 2166136261;
          let nonBlack = 0;
          const b = shot.bitmap;
          for (let i = 0; i < b.length; i += 4) {
            hash = Math.imul(hash ^ b[i]!, 16777619) ^ b[i + 1]! ^ (b[i + 2]! << 8);
            if (b[i]! + b[i + 1]! + b[i + 2]! > 0) nonBlack += 1;
          }
          out.push({ width: shot.width, height: shot.height, bytes: b.length, hash: hash >>> 0, nonBlack: nonBlack / (b.length / 4) });
        }
        return out;
      } finally {
        w.dispose();
      }
    },
    { size, doc: document, frames },
  ) as Promise<FrameSummary[]>;

test('AC: capture frame 1080×1920 menghasilkan bitmap berukuran tepat (juga di layar HiDPI)', async () => {
  const scale = await ctx.app.evaluate(({ screen }) => screen.getPrimaryDisplay().scaleFactor);
  console.log(`scaleFactor layar utama: ${scale}`);
  const [frame] = await render({ width: 1080, height: 1920 }, [60]);
  expect(frame).toMatchObject({ width: 1080, height: 1920, bytes: 1080 * 1920 * 4 });
  expect(frame!.nonBlack).toBeGreaterThan(0.5); // latar fixture tergambar, bukan layar hitam
});

test('ukuran lain (720×1280, skala keluaran) juga persis; frame berbeda → bitmap berbeda; frame sama → identik', async () => {
  const frames = await render({ width: 720, height: 1280 }, [0, 90, 90]);
  for (const f of frames) expect(f).toMatchObject({ width: 720, height: 1280, bytes: 720 * 1280 * 4 });
  expect(frames[1]!.hash).not.toBe(frames[0]!.hash);
  expect(frames[2]!.hash).toBe(frames[1]!.hash);
});

test('ukuran tak valid ditolak sebelum jendela dibuat', async () => {
  const message = await ctx.app.evaluate(async () => {
    const hook = (globalThis as unknown as { __gerakTest: { createRenderWindow(o: { width: number; height: number }): Promise<unknown> } }).__gerakTest;
    try {
      await hook.createRenderWindow({ width: 0, height: 100.5 });
      return 'diterima';
    } catch (e) {
      return (e as Error).message;
    }
  });
  expect(message).toMatch(/Ukuran render tidak valid/);
});

test('keamanan: session terisolasi (memori), tanpa jaringan, tanpa jembatan aplikasi/Node, API seek tersedia', async () => {
  const probe = await ctx.app.evaluate(async ({ session }) => {
    const hook = (globalThis as unknown as { __gerakTest: { createRenderWindow(o: { width: number; height: number }): Promise<{ window: Electron.BrowserWindow; dispose(): void }> } }).__gerakTest;
    const w = await hook.createRenderWindow({ width: 320, height: 568 });
    try {
      const wc = w.window.webContents;
      const result = await wc.executeJavaScript(`(async () => ({
        network: await fetch('https://example.com/').then(() => 'allowed', () => 'blocked'),
        socket: await new Promise((resolve) => { try { const s = new WebSocket('wss://example.com/'); s.onerror = () => resolve('blocked'); s.onopen = () => resolve('allowed'); } catch { resolve('blocked'); } }),
        appBridge: typeof window.gerak,
        node: typeof window.require + '/' + typeof window.process,
        seek: typeof window.gerakRender.seek,
        load: typeof window.gerakRender.load,
        runtime: !!document.querySelector('[data-render-runtime]'),
      }))()`);
      return { ...(result as Record<string, unknown>), isolated: wc.session !== session.defaultSession, persistent: wc.session.isPersistent() };
    } finally {
      w.dispose();
    }
  });
  expect(probe).toEqual({ network: 'blocked', socket: 'blocked', appBridge: 'undefined', node: 'undefined/undefined', seek: 'function', load: 'function', runtime: true, isolated: true, persistent: false });
});

test('dispose menutup jendela; capture setelahnya ditolak dengan pesan jelas', async () => {
  const outcome = await ctx.app.evaluate(async () => {
    const hook = (globalThis as unknown as { __gerakTest: { createRenderWindow(o: { width: number; height: number }): Promise<{ window: Electron.BrowserWindow; capture(): Promise<unknown>; dispose(): void }> } }).__gerakTest;
    const w = await hook.createRenderWindow({ width: 320, height: 568 });
    w.dispose();
    let message = '';
    try {
      await w.capture();
    } catch (e) {
      message = (e as Error).message;
    }
    return { destroyed: w.window.isDestroyed(), message };
  });
  expect(outcome.destroyed).toBe(true);
  expect(outcome.message).toMatch(/sudah ditutup/);
});


/**
 * T-092 — determinisme: frame yang sama harus menghasilkan piksel IDENTIK walau digambar oleh jendela berbeda dan dalam
 * urutan berbeda (ekspor paralel memakai banyak jendela; hasil tak boleh bergantung pada jendela atau riwayat seek).
 */
type Scene = Record<string, unknown> & { elements: Record<string, unknown>[] };
const fixtureDoc = doc as { scenes: Scene[] } & Record<string, unknown>;
const elementOf = (id: string) => fixtureDoc.scenes[0]!.elements.find((e) => e['id'] === id)!;
const docWith = (elements: Record<string, unknown>[]) => ({ ...fixtureDoc, scenes: [{ ...fixtureDoc.scenes[0]!, durationInFrames: 150, elements }] });

/** 10 nomor frame acak tetapi tetap (PRNG berbiji) dalam rentang adegan. */
function randomFrames(seed: number, count: number, max: number): number[] {
  let x = seed;
  const out = new Set<number>();
  while (out.size < count) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    out.add(x % max);
  }
  return [...out];
}

const CASES: [string, Record<string, unknown>[]][] = [
  ['2D (teks + SVG + bentuk)', [elementOf('e2'), elementOf('e3')]],
  ['partikel', [elementOf('e4')]],
  ['chart', [{ id: 'grafik1', name: 'Grafik', type: 'chart', from: 0, transform: { x: 0, y: 0, width: 800, height: 500 }, chartType: 'bar', data: [{ label: 'A', value: 30 }, { label: 'B', value: 80 }, { label: 'C', value: 55 }], showValues: true }]],
];

for (const [name, elements] of CASES) {
  test(`AC T-092: ${name} — 10 frame acak digambar dua kali (jendela berbeda, urutan dibalik) → piksel identik`, async () => {
    test.setTimeout(120_000);
    const document = docWith(elements);
    const frames = randomFrames(0x5eed + name.length, 10, 150);
    const first = await render({ width: 360, height: 640 }, frames, document);
    const second = await render({ width: 360, height: 640 }, [...frames].reverse(), document);
    const byFrame = (list: FrameSummary[], order: number[]) => new Map(order.map((f, i) => [f, list[i]!.hash]));
    const a = byFrame(first, frames);
    const b = byFrame(second, [...frames].reverse());
    for (const f of frames) expect(b.get(f), `frame ${f}`).toBe(a.get(f));
    // Bukan lulus karena semua frame sama/kosong: animasi memang membuat sebagian frame berbeda.
    expect(new Set(a.values()).size).toBeGreaterThan(1);
  });
}

/** Lottie kecil dengan aset NYATA (kotak merah bergerak): tanpa aset, Lottie fixture (libraryId) tak menggambar apa pun dan tes jadi hampa. */
const LOTTIE = {
  v: '5.7.0', fr: 30, ip: 0, op: 60, w: 200, h: 200, nm: 'uji', ddd: 0, assets: [],
  layers: [{ ddd: 0, ind: 1, ty: 4, nm: 'kotak', sr: 1, ks: { o: { a: 0, k: 100 }, r: { a: 0, k: 0 }, p: { a: 1, k: [{ t: 0, s: [30, 100, 0], e: [170, 100, 0], i: { x: [0.5], y: [1] }, o: { x: [0.5], y: [0] } }, { t: 60, s: [170, 100, 0] }] }, a: { a: 0, k: [0, 0, 0] }, s: { a: 0, k: [100, 100, 100] } }, ao: 0, shapes: [{ ty: 'gr', it: [{ ty: 'rc', d: 1, s: { a: 0, k: [60, 60] }, p: { a: 0, k: [0, 0] }, r: { a: 0, k: 0 } }, { ty: 'fl', c: { a: 0, k: [1, 0.2, 0.2, 1] }, o: { a: 0, k: 100 }, r: 1 }, { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } }] }], ip: 0, op: 60, st: 0, bm: 0 }],
};

test('AC T-092: Lottie (aset nyata, bergerak) — 10 frame acak digambar dua kali (jendela berbeda, urutan dibalik) → piksel identik', async () => {
  test.setTimeout(120_000);
  const root = mkdtempSync(join(tmpdir(), 'gerak-lottie-'));
  mkdirSync(join(root, 'assets'));
  writeFileSync(join(root, 'assets', 'kotak.json'), JSON.stringify(LOTTIE));
  const app = await launchApp({ args: ['--lang=id'], env: { GERAK_E2E_TEST_HOOKS: '1', GERAK_E2E_ASSET_ROOT: root } });
  try {
    const document = {
      ...fixtureDoc,
      id: 'e2e',
      assets: [{ id: 'lot1', kind: 'lottie', path: 'assets/kotak.json', sha256: 'a'.repeat(64), bytes: 1000, name: 'kotak' }],
      scenes: [{ ...fixtureDoc.scenes[0]!, durationInFrames: 150, elements: [{ id: 'lot', name: 'Kotak', type: 'lottie', from: 0, transform: { x: 0, y: 0, width: 600, height: 600 }, assetId: 'lot1', loop: true }] }],
    };
    const run = (frames: number[]) =>
      app.app.evaluate(
        async (_e, args) => {
          const hook = (globalThis as unknown as { __gerakTest: { createRenderWindow(o: { width: number; height: number }): Promise<{ load(d: unknown): Promise<void>; seek(f: number): Promise<void>; capture(): Promise<{ bitmap: Buffer }>; dispose(): void }> } }).__gerakTest;
          const w = await hook.createRenderWindow({ width: 360, height: 640 });
          try {
            await w.load(args.doc);
            const out: { hash: number; red: number }[] = [];
            for (const f of args.frames) {
              await w.seek(f);
              const b = (await w.capture()).bitmap;
              let hash = 2166136261;
              let red = 0;
              for (let i = 0; i < b.length; i += 4) {
                hash = Math.imul(hash ^ b[i]!, 16777619) ^ b[i + 1]! ^ (b[i + 2]! << 8);
                if (b[i + 2]! > 200 && b[i + 1]! < 90 && b[i]! < 90) red += 1; // piksel merah kotak Lottie (BGRA)
              }
              out.push({ hash: hash >>> 0, red });
            }
            return out;
          } finally {
            w.dispose();
          }
        },
        { doc: document, frames },
      ) as Promise<{ hash: number; red: number }[]>;
    const frames = randomFrames(0x10771e, 10, 150);
    const first = await run(frames);
    const second = await run([...frames].reverse());
    const a = new Map(frames.map((f, i) => [f, first[i]!]));
    const b = new Map([...frames].reverse().map((f, i) => [f, second[i]!]));
    for (const f of frames) expect(b.get(f)!.hash, `frame ${f}`).toBe(a.get(f)!.hash);
    // Lottie benar-benar tergambar dan bergerak (kotak merah ada, hash berbeda antar frame).
    expect([...a.values()].every((x) => x.red > 100)).toBe(true);
    expect(new Set([...a.values()].map((x) => x.hash)).size).toBeGreaterThan(1);
  } finally {
    await app.app.close();
  }
});
