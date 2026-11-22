import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

let ctx: LaunchedApp;
test.beforeAll(async () => {
  ctx = await launchApp();
  // Folder proyek di dalam userData uji, bukan Documents milik pengguna.
  const projectsDir = join(ctx.userData, 'Proyek');
  const r = await ctx.page.evaluate((dir) => window.gerak.invoke('settings:set', { projectsDir: dir }), projectsDir);
  expect(r.ok).toBe(true);
});
test.afterAll(async () => {
  await ctx.app.close();
});

test('buat → daftar → buka → simpan → ganti nama → duplikat, end-to-end lewat IPC', async () => {
  const created = await ctx.page.evaluate(() => window.gerak.invoke('project:create', { title: 'Uji Coba E2E', aspect: '9:16', themeId: 'flat-2d' }));
  expect(created.ok).toBe(true);
  if (!created.ok) return;
  const id = created.data.id;
  const folder = readdirSync(join(ctx.userData, 'Proyek')).find((f) => f.endsWith(`-${id}`));
  expect(folder).toMatch(/^uji-coba-e2e-/);
  expect(existsSync(join(ctx.userData, 'Proyek', folder!, 'project.json'))).toBe(true);

  const list = await ctx.page.evaluate(() => window.gerak.invoke('project:list', {}));
  expect(list).toMatchObject({ ok: true, data: [{ id, title: 'Uji Coba E2E', aspect: '9:16' }] });

  const opened = await ctx.page.evaluate((i) => window.gerak.invoke('project:open', { id: i }), id);
  expect(opened).toMatchObject({ ok: true, data: { id, meta: { title: 'Uji Coba E2E' } } });

  const saved = await ctx.page.evaluate(async (i) => {
    const o = await window.gerak.invoke('project:open', { id: i });
    if (!o.ok) throw new Error('open gagal');
    return window.gerak.invoke('project:save', { id: i, doc: { ...o.data, meta: { ...o.data.meta, brief: 'brief baru' } } });
  }, id);
  expect(saved.ok).toBe(true);
  const onDisk = JSON.parse(readFileSync(join(ctx.userData, 'Proyek', folder!, 'project.json'), 'utf8')) as { meta: { brief: string } };
  expect(onDisk.meta.brief).toBe('brief baru');

  expect(await ctx.page.evaluate((i) => window.gerak.invoke('project:rename', { id: i, title: 'Nama Baru' }), id)).toMatchObject({ ok: true, data: { title: 'Nama Baru' } });

  const copy = await ctx.page.evaluate((i) => window.gerak.invoke('project:duplicate', { id: i }), id);
  expect(copy).toMatchObject({ ok: true, data: { title: 'Nama Baru (salinan)' } });
  const after = await ctx.page.evaluate(() => window.gerak.invoke('project:list', {}));
  expect(after.ok && after.data).toHaveLength(2);
});

test('id tidak ada / berbahaya → NOT_FOUND; input tak valid → VALIDATION', async () => {
  for (const id of ['hantu', '../../etc/passwd']) {
    expect(await ctx.page.evaluate((i) => window.gerak.invoke('project:open', { id: i }), id)).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  }
  expect(await ctx.page.evaluate(() => window.gerak.invoke('project:create', { title: '', aspect: '9:16', themeId: 'x' }))).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
  // @ts-expect-error aspek di luar daftar
  expect(await ctx.page.evaluate(() => window.gerak.invoke('project:create', { title: 'x', aspect: '3:2', themeId: 'x' }))).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
});

test('hapus gerak.db → buka app → semua proyek muncul kembali (T-034)', async () => {
  const before = await ctx.page.evaluate(() => window.gerak.invoke('project:list', {}));
  expect(before.ok && before.data.length).toBeGreaterThanOrEqual(2);
  const titles = before.ok ? before.data.map((p) => p.title).sort() : [];
  await ctx.app.close();
  for (const f of readdirSync(ctx.userData)) if (f.startsWith('gerak.db')) rmSync(join(ctx.userData, f));
  expect(existsSync(join(ctx.userData, 'gerak.db'))).toBe(false);

  ctx = await launchApp({ userDataDir: ctx.userData });
  await expect
    .poll(async () => {
      const r = await ctx.page.evaluate(() => window.gerak.invoke('project:list', {}));
      return r.ok ? r.data.map((p) => p.title).sort() : [];
    })
    .toEqual(titles);
});

test.describe('impor aset (T-035)', () => {
  const svgDirty = '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><rect id="ok" width="9" height="9"/></svg>';

  test('asset:importBytes membersihkan SVG, menyimpan di assets/, dan tidak menggandakan duplikat', async () => {
    const created = await ctx.page.evaluate(() => window.gerak.invoke('project:create', { title: 'Proyek Aset', aspect: '1:1', themeId: 'flat-2d' }));
    if (!created.ok) throw new Error('create gagal');
    const pid = created.data.id;
    const run = (name: string, text: string) =>
      ctx.page.evaluate(({ id, n, t }) => window.gerak.invoke('asset:importBytes', { projectId: id, name: n, data: new TextEncoder().encode(t) }), { id: pid, n: name, t: text });

    const first = await run('jahat.svg', svgDirty);
    expect(first).toMatchObject({ ok: true, data: { ok: true, duplicate: false, ref: { kind: 'svg' } } });
    const second = await run('lagi.svg', svgDirty);
    expect(second).toMatchObject({ ok: true, data: { ok: true, duplicate: true } });

    const folder = readdirSync(join(ctx.userData, 'Proyek')).find((f) => f.endsWith(`-${pid}`))!;
    const files = readdirSync(join(ctx.userData, 'Proyek', folder, 'assets'));
    expect(files).toHaveLength(1);
    const stored = readFileSync(join(ctx.userData, 'Proyek', folder, 'assets', files[0]!), 'utf8');
    expect(stored).not.toMatch(/script|onload|alert/i);
    expect(stored).toContain('id="ok"');
  });

  test('berkas berbahaya ditolak berdasarkan isi; proyek tidak ada → NOT_FOUND; tanpa kanal impor-path', async () => {
    const bad = await ctx.page.evaluate(() => window.gerak.invoke('asset:importBytes', { projectId: 'hantu', name: 'x.png', data: new Uint8Array([1, 2, 3, 4]) }));
    expect(bad).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    const projects = await ctx.page.evaluate(() => window.gerak.invoke('project:list', {}));
    const pid = projects.ok ? projects.data[0]!.id : '';
    const unsupported = await ctx.page.evaluate((id) => window.gerak.invoke('asset:importBytes', { projectId: id, name: 'virus.png', data: new TextEncoder().encode('#!/bin/sh\nrm -rf /') }), pid);
    expect(unsupported).toMatchObject({ ok: true, data: { ok: false, reason: 'error.asset.unsupported' } });
    const byPath = await ctx.page.evaluate((id) =>
      // @ts-expect-error renderer tidak boleh punya kanal impor berbasis path
      window.gerak.invoke('asset:import', { projectId: id, paths: ['/etc/passwd'] }), pid);
    expect(byPath).toMatchObject({ ok: false, error: { userMessage: 'error.ipc.unknownChannel' } });
  });
});
