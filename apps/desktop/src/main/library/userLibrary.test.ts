import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createUserLibrary, MAX_USER_PROPS, MAX_USER_SVG_BYTES } from './userLibrary';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><g id="part-sail" data-pivot="0.5,1"><path d="M0 0h10v10z"/></g><g id="part-hull"/></svg>';
const dirs: string[] = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'gerak-lib-'));
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
const make = (dir = tmp(), tick = { n: 0 }) => ({ dir, lib: createUserLibrary({ dir, now: () => new Date(Date.UTC(2026, 10, 22, 0, 0, tick.n++)) }) });

describe('createUserLibrary', () => {
  it('menyimpan, mendaftar (terbaru dulu), dan membaca SVG; bagian terdeteksi dari id part-*', async () => {
    const { lib, dir } = make();
    const a = await lib.save({ svg: SVG, description: 'Kapal layar kayu', source: 'ai', model: 'claude-sonnet-5-5' });
    const b = await lib.save({ svg: SVG.replace('M0 0', 'M1 1'), description: 'Matahari tersenyum', source: 'import' });
    expect(a.duplicate).toBe(false);
    expect(a.entry.id).toMatch(/^user\/kapal-layar-kayu-[0-9a-f]{8}$/);
    expect(a.entry.parts.map((p) => p.id)).toEqual(['sail', 'hull']);
    expect(a.entry.model).toBe('claude-sonnet-5-5');
    expect((await lib.entries()).map((e) => e.id)).toEqual([b.entry.id, a.entry.id]);
    expect(await lib.svgOf(a.entry.id)).toBe(SVG);
    expect(readdirSync(join(dir, 'props')).sort()).toHaveLength(2);
    // Tag ID + padanan Inggris dari leksikon.
    expect(a.entry.tags.id).toEqual(expect.arrayContaining(['kapal', 'layar', 'kayu']));
    expect(a.entry.tags.en).toEqual(expect.arrayContaining(['ship', 'boat']));
  });

  it('idempoten menurut isi SVG: menyimpan lagi → id sama, metadata diperbarui, tidak menggandakan', async () => {
    const { lib } = make();
    const a = await lib.save({ svg: SVG, description: 'Kapal layar', source: 'ai' });
    const again = await lib.save({ svg: SVG, description: 'Kapal layar', tags: ['nusantara'], source: 'ai' });
    expect(again.duplicate).toBe(true);
    expect(again.entry.id).toBe(a.entry.id);
    expect(again.entry.tags.id).toContain('nusantara');
    expect(await lib.entries()).toHaveLength(1);
  });

  it('items() menghasilkan LibraryItem siap indeks (jenis prop, tanpa tema)', async () => {
    const { lib } = make();
    const { entry } = await lib.save({ svg: SVG, description: 'Kapal layar kayu', source: 'ai' });
    expect(await lib.items()).toEqual([{ id: entry.id, kind: 'prop', tags: entry.tags, description: 'Kapal layar kayu', parts: entry.parts }]);
  });

  it('persisten antar instance (antar sesi)', async () => {
    const { lib, dir } = make();
    const { entry } = await lib.save({ svg: SVG, description: 'Kapal layar', source: 'ai' });
    const reopened = createUserLibrary({ dir });
    expect((await reopened.entries()).map((e) => e.id)).toEqual([entry.id]);
    expect(await reopened.svgOf(entry.id)).toBe(SVG);
  });

  it('hapus: indeks dan berkas hilang; id tak dikenal diabaikan', async () => {
    const { lib, dir } = make();
    const { entry } = await lib.save({ svg: SVG, description: 'Kapal layar', source: 'ai' });
    await lib.remove(entry.id);
    await lib.remove('user/tidak-ada');
    await lib.remove('../../etc/passwd');
    expect(await lib.entries()).toEqual([]);
    expect(await lib.svgOf(entry.id)).toBeUndefined();
    expect(readdirSync(join(dir, 'props'))).toEqual([]);
  });

  it('menolak: bukan SVG, terlalu besar, markup berbahaya, pustaka penuh — dengan kunci i18n', async () => {
    const { lib } = make();
    await expect(lib.save({ svg: '<html/>', description: 'x y z', source: 'import' })).rejects.toMatchObject({ code: 'VALIDATION', userMessage: 'error.library.notSvg' });
    await expect(lib.save({ svg: `<svg>${'a'.repeat(MAX_USER_SVG_BYTES)}</svg>`, description: 'x y z', source: 'import' })).rejects.toMatchObject({ userMessage: 'error.library.tooLarge' });
    await expect(lib.save({ svg: '<svg><script>x()</script></svg>', description: 'x y z', source: 'import' })).rejects.toMatchObject({ userMessage: 'error.library.unsafeSvg' });
    const { dir } = make();
    const full = createUserLibrary({ dir });
    const entries = Array.from({ length: MAX_USER_PROPS }, (_, i) => ({ id: `user/p-${i}`, description: 'd', tags: { id: [], en: [] }, parts: [], source: 'ai', createdAt: '2026-01-01T00:00:00.000Z', bytes: 1 }));
    writeFileSync(join(dir, 'index.json'), JSON.stringify(entries));
    await expect(full.save({ svg: SVG, description: 'penuh sudah', source: 'ai' })).rejects.toMatchObject({ userMessage: 'error.library.full' });
  });

  it('indeks rusak → dipindah ke index.rusak.json dan pustaka dianggap kosong (SVG di disk tidak dihapus)', async () => {
    const { dir, lib } = make();
    const { entry } = await lib.save({ svg: SVG, description: 'Kapal layar', source: 'ai' });
    writeFileSync(join(dir, 'index.json'), '{rusak');
    expect(await lib.entries()).toEqual([]);
    expect(readFileSync(join(dir, 'index.rusak.json'), 'utf8')).toBe('{rusak');
    expect(readdirSync(join(dir, 'props'))).toHaveLength(1);
    expect(await lib.svgOf(entry.id)).toBe(SVG);
  });

  it('operasi bersamaan diserialkan: 20 simpan paralel semuanya tercatat', async () => {
    const { lib } = make();
    await Promise.all(Array.from({ length: 20 }, (_, i) => lib.save({ svg: SVG.replace('M0 0', `M${i} 0`), description: `prop nomor ${i}`, source: 'import' })));
    expect(await lib.entries()).toHaveLength(20);
  });
});
