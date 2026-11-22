import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g id="part-flag" data-pivot="0,0.5"><path d="M10 10h60l-10 20 10 20H10z" fill="var(--p-accent)"/></g></svg>';

let ctx: LaunchedApp;
let projectId = '';
let assetId = '';

test.beforeAll(async () => {
  ctx = await launchApp();
  expect((await ctx.page.evaluate((d) => window.gerak.invoke('settings:set', { projectsDir: d }), join(ctx.userData, 'Proyek'))).ok).toBe(true);
  const created = await ctx.page.evaluate(() => window.gerak.invoke('project:create', { title: 'Perpustakaan', aspect: '9:16', themeId: 'flat-2d' }));
  if (!created.ok) throw new Error('create gagal');
  projectId = created.data.id;
  // Impor SVG lalu catat referensinya di dokumen (sama seperti yang dilakukan UI).
  const ref = await ctx.page.evaluate(
    async ({ id, svg }) => {
      const imported = await window.gerak.invoke('asset:importBytes', { projectId: id, name: 'bendera.svg', data: new TextEncoder().encode(svg) });
      if (!imported.ok || !imported.data.ok) throw new Error('impor gagal');
      const opened = await window.gerak.invoke('project:open', { id });
      if (!opened.ok) throw new Error('open gagal');
      await window.gerak.invoke('project:save', { id, doc: { ...opened.data, assets: [...opened.data.assets, imported.data.ref] } });
      return imported.data.ref;
    },
    { id: projectId, svg: SVG },
  );
  assetId = ref.id;
});
test.afterAll(async () => {
  await ctx.app.close();
});

const list = () => ctx.page.evaluate(() => window.gerak.invoke('library:list', undefined));

test('Pustaka Saya: simpan dari aset proyek → daftar → hapus, lewat IPC dan tersimpan di userData/library', async () => {
  expect(await list()).toEqual({ ok: true, data: [] });

  // SVG impor wajib punya deskripsi.
  const noDesc = await ctx.page.evaluate(({ p, a }) => window.gerak.invoke('library:saveFromAsset', { projectId: p, assetId: a }), { p: projectId, a: assetId });
  expect(noDesc).toMatchObject({ ok: false, error: { code: 'VALIDATION', userMessage: 'error.library.needsDescription' } });

  const saved = await ctx.page.evaluate(({ p, a }) => window.gerak.invoke('library:saveFromAsset', { projectId: p, assetId: a, description: 'Bendera segitiga merah', tags: ['kapal'] }), { p: projectId, a: assetId });
  expect(saved).toMatchObject({ ok: true, data: { source: 'import', description: 'Bendera segitiga merah', parts: ['flag'] } });
  if (!saved.ok) return;
  expect(saved.data.id).toMatch(/^user\/bendera-segitiga-merah-[0-9a-f]{8}$/);
  expect(saved.data.tags).toEqual(expect.arrayContaining(['kapal', 'bendera']));

  const libDir = join(ctx.userData, 'library');
  expect(existsSync(join(libDir, 'index.json'))).toBe(true);
  expect(readdirSync(join(libDir, 'props'))).toHaveLength(1);

  // Menyimpan lagi tidak menggandakan.
  await ctx.page.evaluate(({ p, a }) => window.gerak.invoke('library:saveFromAsset', { projectId: p, assetId: a, description: 'Bendera segitiga merah' }), { p: projectId, a: assetId });
  expect(await list()).toMatchObject({ ok: true, data: [{ id: saved.data.id }] });

  expect(await ctx.page.evaluate((id) => window.gerak.invoke('library:remove', { id }), saved.data.id)).toEqual({ ok: true, data: undefined });
  expect(await list()).toEqual({ ok: true, data: [] });
  expect(readdirSync(join(libDir, 'props'))).toHaveLength(0);
});

test('aset yang tidak ada dan id tidak valid ditolak dengan error jelas', async () => {
  expect(await ctx.page.evaluate((p) => window.gerak.invoke('library:saveFromAsset', { projectId: p, assetId: 'tidak-ada', description: 'abc' }), projectId)).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  // @ts-expect-error sengaja mengirim id di luar pola user/…
  expect(await ctx.page.evaluate(() => window.gerak.invoke('library:remove', { id: '../../etc/passwd' }))).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
});
