import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

/**
 * Elemen code (T-130) di Electron nyata: render deterministik lewat sandbox, kode jahat tak berefek, kode macet tidak
 * membekukan Studio dan menggagalkan ekspor dengan pesan jelas, serta kunci Pro di ekspor.
 */
type Doc = { id: string; meta: { title: string }; scenes: { elements: Record<string, unknown>[] }[] };
const fixture = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'spec-v3-code.json'), 'utf8')) as Doc;
const withSource = (source: string): Doc => {
  const d = structuredClone(fixture);
  const el = d.scenes[0]!.elements.find((e) => e['type'] === 'code')!;
  el['source'] = source;
  return d;
};
const withoutCode = (): Doc => {
  const d = structuredClone(fixture);
  d.scenes[0]!.elements = d.scenes[0]!.elements.filter((e) => e['type'] !== 'code');
  return d;
};

const haveFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

interface FrameSummary {
  hash: number;
}

/** Render beberapa frame di jendela offscreen (hook uji) dan kembalikan hash tiap bitmap; galat dilempar ulang sebagai pesan. */
const render = (ctx: LaunchedApp, document: unknown, frames: number[]) =>
  ctx.app.evaluate(
    async (_electron, args) => {
      const hook = (globalThis as unknown as { __gerakTest: { createRenderWindow(o: { width: number; height: number }): Promise<{ load(d: unknown): Promise<void>; seek(f: number): Promise<void>; capture(): Promise<{ bitmap: Buffer }>; dispose(): void }> } }).__gerakTest;
      const w = await hook.createRenderWindow({ width: 360, height: 640 });
      try {
        await w.load(args.doc);
        const out: { hash: number }[] = [];
        for (const f of args.frames) {
          await w.seek(f);
          const b = (await w.capture()).bitmap;
          let hash = 2166136261;
          for (let i = 0; i < b.length; i += 4) hash = Math.imul(hash ^ b[i]!, 16777619) ^ b[i + 1]! ^ (b[i + 2]! << 8);
          out.push({ hash: hash >>> 0 });
        }
        return { ok: true as const, out };
      } catch (e) {
        return { ok: false as const, message: e instanceof Error ? e.message : String(e) };
      } finally {
        w.dispose();
      }
    },
    { doc: document, frames },
  ) as Promise<{ ok: true; out: FrameSummary[] } | { ok: false; message: string }>;

async function makeProject(page: Page, doc: Doc): Promise<string> {
  const created = await page.evaluate(() => window.gerak.invoke('project:create', { title: 'Kode', brief: 'x', language: 'id', aspect: '9:16', themeId: 'kids-cartoon' }));
  if (!created.ok) throw new Error('project:create gagal');
  const id = created.data.id;
  const saved = await page.evaluate(([i, d]) => window.gerak.invoke('project:save', { id: i as string, doc: { ...(d as object), id: i } as never }), [id, doc] as const);
  if (!saved.ok) throw new Error('project:save gagal');
  return id;
}

/** Menunggu akhir job ekspor lewat event (tanpa UI). */
const exportJob = (page: Page, projectId: string) =>
  page.evaluate(
    (id) =>
      new Promise<{ started: boolean; code?: string; done?: boolean; error?: string }>((resolve) => {
        void window.gerak.invoke('render:start', { projectId: id, preset: 'draft' }).then((r) => {
          if (!r.ok) return resolve({ started: false, code: r.error.code });
          const jobId = r.data.jobId;
          window.gerak.on('job:done', (e) => e.jobId === jobId && resolve({ started: true, done: true }));
          window.gerak.on('job:error', (e) => e.jobId === jobId && resolve({ started: true, error: e.error.code }));
        });
      }),
    projectId,
  );

test.describe('elemen code — Pro (GERAK_DEV_PRO=1)', () => {
  let ctx: LaunchedApp;
  test.beforeAll(async () => {
    ctx = await launchApp({ args: ['--lang=id'], env: { GERAK_E2E_TEST_HOOKS: '1', GERAK_DEV_PRO: '1' } });
  });
  test.afterAll(async () => {
    await ctx.app.close();
  });

  test('frame sama dirender 2× → hash identik, juga setelah seek mundur; elemen code benar-benar tergambar', async () => {
    const a = await render(ctx, fixture, [30, 60, 30]);
    expect(a.ok, a.ok ? '' : a.message).toBe(true);
    if (!a.ok) return;
    expect(a.out[0]!.hash).toBe(a.out[2]!.hash);
    const again = await render(ctx, fixture, [30]);
    expect(again.ok && again.out[0]!.hash).toBe(a.out[0]!.hash);
    const plain = await render(ctx, withoutCode(), [30]);
    expect(plain.ok && plain.out[0]!.hash).not.toBe(a.out[0]!.hash);
  });

  test('kode jahat tidak berefek pada halaman aplikasi dan tidak memanggil jaringan', async () => {
    const evil = withSource(
      "try { parent.__pwned = 1; } catch (e) {} try { top.location.href = 'https://example.com'; } catch (e) {} try { fetch('https://example.com/x'); } catch (e) {} try { self.gerak && self.gerak.invoke('project:delete', { id: 'x' }); } catch (e) {} return '<rect width=\"20\" height=\"20\" fill=\"red\"/>';",
    );
    const requests: string[] = [];
    ctx.page.on('request', (r) => requests.push(r.url()));
    const id = await makeProject(ctx.page, evil);
    await ctx.page.evaluate((i) => {
      location.hash = `#/project/${i}/studio`;
    }, id);
    await ctx.page.getByRole('heading', { level: 1, name: fixture.meta.title }).waitFor();
    const before = { title: await ctx.page.title() };
    // Putar sebentar agar kode jahat benar-benar dijalankan di sandbox.
    await ctx.page.keyboard.press('Space');
    await ctx.page.waitForTimeout(1500);
    expect(await ctx.page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
    expect(await ctx.page.title()).toBe(before.title);
    expect(ctx.page.url()).toContain(`#/project/${id}/studio`);
    expect(requests.filter((u) => u.includes('example.com'))).toEqual([]);
    const r = await render(ctx, evil, [30]);
    expect(r.ok).toBe(true);
  });

  test('svg yang mencoba keluar ke HTML (div/style/onload) dibersihkan sebelum masuk DOM Studio', async () => {
    const breakout = withSource(
      "return '</svg><div id=\"injected\" style=\"position:fixed;inset:0\">x</div><style id=\"injected-style\">*{display:none}</style><svg/onload=\"window.__xss=1\"><rect width=\"10\" height=\"10\"/>';",
    );
    breakout.scenes[0]!.elements.find((e) => e['type'] === 'code')!['from'] = 0;
    const id = await makeProject(ctx.page, breakout);
    await ctx.page.evaluate((i) => {
      location.hash = `#/project/${i}/studio`;
    }, id);
    await ctx.page.getByRole('heading', { level: 1, name: fixture.meta.title }).waitFor();
    await expect.poll(() => ctx.page.evaluate(() => document.querySelector('[data-gk-code] svg') !== null), { timeout: 10_000 }).toBe(true);
    expect(await ctx.page.evaluate(() => ({ div: !!document.getElementById('injected'), style: !!document.getElementById('injected-style'), xss: (window as unknown as { __xss?: number }).__xss }))).toEqual({ div: false, style: false, xss: undefined });
  });

  test('while(true): Studio tetap responsif; render ekspor gagal dengan CODE_SCENE_TIMEOUT', async () => {
    const hang = withSource('while (true) {}');
    const id = await makeProject(ctx.page, hang);
    await ctx.page.evaluate((i) => {
      location.hash = `#/project/${i}/studio`;
    }, id);
    await ctx.page.getByRole('heading', { level: 1, name: fixture.meta.title }).waitFor();
    await ctx.page.waitForTimeout(1000);
    for (let i = 0; i < 5; i++) {
      const t0 = Date.now();
      await ctx.page.evaluate(() => 1);
      expect(Date.now() - t0).toBeLessThan(500);
    }
    const r = await render(ctx, hang, [30]);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toContain('CODE_SCENE_TIMEOUT');
  });

  test('galat compile pada elemen yang tampil di frame 0 menggagalkan render (tidak lolos sebagai frame kosong)', async () => {
    const strictOnly = withSource('with (api) { return ""; }');
    strictOnly.scenes[0]!.elements.find((e) => e['type'] === 'code')!['from'] = 0;
    const r = await render(ctx, strictOnly, [0]);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toContain('CODE_SCENE_TIMEOUT');
  });

  test('proyek yang kodenya belum disetujui: ekspor ditolak FORBIDDEN walau Pro (gerbang ada di main); stripCode tetap bisa', async () => {
    test.skip(!haveFfmpeg, 'ffmpeg tidak ada di PATH');
    const id = await makeProject(ctx.page, fixture);
    const projectsDir = join(ctx.userData, 'Proyek');
    const folder = join(projectsDir, readdirSync(projectsDir).find((n) => n.endsWith(id))!);
    writeFileSync(join(folder, 'project-local.json'), JSON.stringify({ codeTrusted: false }));
    expect(await exportJob(ctx.page, id)).toEqual({ started: false, code: 'FORBIDDEN' });
    expect(await ctx.page.evaluate((i) => window.gerak.invoke('project:codeTrust', { id: i }), id)).toEqual({ ok: true, data: { trusted: false } });
    await ctx.page.evaluate((i) => window.gerak.invoke('project:trustCode', { id: i }), id);
    expect(await exportJob(ctx.page, id)).toMatchObject({ started: true, done: true });
  });

  test('ekspor dengan elemen code berhasil saat Pro', async () => {
    test.skip(!haveFfmpeg, 'ffmpeg tidak ada di PATH');
    const id = await makeProject(ctx.page, fixture);
    const result = await exportJob(ctx.page, id);
    expect(result).toMatchObject({ started: true, done: true });
    const projectsDir = join(ctx.userData, 'Proyek');
    const folder = readdirSync(projectsDir).find((n) => n.endsWith(id))!;
    expect(readdirSync(join(projectsDir, folder, 'renders')).some((f) => f.endsWith('.mp4'))).toBe(true);
  });
});

test.describe('elemen code — Gratis', () => {
  let ctx: LaunchedApp;
  test.beforeAll(async () => {
    ctx = await launchApp({ args: ['--lang=id'] });
  });
  test.afterAll(async () => {
    await ctx.app.close();
  });

  test('ekspor proyek berisi elemen code ditolak dengan PRO_REQUIRED sebelum job dibuat', async () => {
    test.skip(!haveFfmpeg, 'ffmpeg tidak ada di PATH');
    const id = await makeProject(ctx.page, fixture);
    expect(await exportJob(ctx.page, id)).toEqual({ started: false, code: 'PRO_REQUIRED' });
    expect(await ctx.page.evaluate(() => window.gerak.invoke('app:entitlements', undefined))).toEqual({ ok: true, data: { pro: false } });
  });
});
