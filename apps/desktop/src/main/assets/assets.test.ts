import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAssetService, type AssetService } from './assetService';
import { lottieHasExternalAssets, sniff } from './sniff';
import { sanitizeSvgInMain } from './svgSanitizer';

const enc = (s: string) => new TextEncoder().encode(s);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3, 4]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46]);
const LOTTIE = JSON.stringify({ v: '5.7.0', fr: 30, ip: 0, op: 60, w: 100, h: 100, layers: [], assets: [] });
const SVG_OK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient></defs><g id="part-sail"><rect id="r" width="50" height="50" fill="url(#g)"/></g><circle cx="50" cy="50" r="10" style="fill:url(#g)"/></svg>';

describe('sanitasi SVG (DOMPurify + jsdom)', () => {
  it('mempertahankan konten gambar yang sah: bentuk, gradien, id part-*, viewBox, rujukan #fragment', async () => {
    const out = await sanitizeSvgInMain(SVG_OK);
    expect(out).toMatch(/^<svg[^>]*xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    for (const keep of ['viewBox="0 0 100 100"', '<linearGradient id="g">', 'id="part-sail"', '<rect', 'fill="url(#g)"', '<circle', 'stop-color="#f00"']) expect(out).toContain(keep);
  });

  it.each([
    ['<script>', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="1" height="1"/></svg>', ['script', 'alert']],
    ['onload', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="1" height="1"/></svg>', ['onload', 'alert']],
    ['onclick/onmouseover pada elemen', '<svg xmlns="http://www.w3.org/2000/svg"><rect onclick="x()" onmouseover="y()" width="1" height="1"/></svg>', ['onclick', 'onmouseover', 'x()']],
    ['foreignObject', '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><iframe src="https://evil"></iframe></foreignObject></svg>', ['foreignObject', 'iframe', 'evil']],
    ['href javascript:', '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><rect width="1" height="1"/></a></svg>', ['javascript']],
    ['xlink:href eksternal', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image xlink:href="https://evil.example/x.png" width="1" height="1"/></svg>', ['evil.example']],
    ['use eksternal', '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://evil.example/s.svg#a"/></svg>', ['evil.example']],
    ['data: html di href', '<svg xmlns="http://www.w3.org/2000/svg"><a href="data:text/html;base64,PHNjcmlwdD4="><rect/></a></svg>', ['data:text']],
    ['style url eksternal', '<svg xmlns="http://www.w3.org/2000/svg"><rect style="fill:url(https://evil.example/a)" width="1" height="1"/></svg>', ['evil.example']],
    ['fill url eksternal', '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="url(https://evil.example/a)" width="1" height="1"/></svg>', ['evil.example']],
    ['@import dalam style', '<svg xmlns="http://www.w3.org/2000/svg"><rect style="@import url(//evil.example/x.css)" width="1" height="1"/></svg>', ['evil.example']],
    ['<style>', '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(https://evil.example/x.css);rect{fill:red}</style><rect width="1" height="1"/></svg>', ['<style', 'evil.example']],
    ['SMIL <set> pengubah href', '<svg xmlns="http://www.w3.org/2000/svg"><a href="#x"><set attributeName="href" to="javascript:alert(1)"/><rect width="1" height="1"/></a></svg>', ['<set', 'javascript']],
    ['<animate> pengubah href', '<svg xmlns="http://www.w3.org/2000/svg"><a><animate attributeName="href" values="javascript:alert(1)"/><rect width="1" height="1"/></a></svg>', ['<animate', 'javascript']],
    ['mXSS lewat namespace', '<svg xmlns="http://www.w3.org/2000/svg"><style><![CDATA[</style><img src=x onerror=alert(1)>]]></style><rect width="1" height="1"/></svg>', ['onerror', '<img']],
  ])('membuang %s', async (_name, dirty, forbidden) => {
    const out = (await sanitizeSvgInMain(dirty)).toLowerCase();
    for (const f of forbidden) expect(out, `masih memuat ${f}`).not.toContain(f.toLowerCase());
    expect(out).toContain('<svg');
  });

  it('bentuk yang aman tetap ada setelah bagian berbahaya dibuang', async () => {
    const out = await sanitizeSvgInMain('<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><script>x()</script><rect id="aman" width="5" height="5"/></svg>');
    expect(out).toContain('id="aman"');
  });

  it('bukan SVG setelah dibersihkan → ditolak', async () => {
    await expect(sanitizeSvgInMain('<div>halo</div>')).rejects.toThrow();
    await expect(sanitizeSvgInMain('<script>alert(1)</script>')).rejects.toThrow();
  });

  it('idempoten: membersihkan hasil sanitasi tidak mengubahnya lagi', async () => {
    const once = await sanitizeSvgInMain(SVG_OK + '<script>x</script>');
    expect(await sanitizeSvgInMain(once)).toBe(once);
  });
});

describe('sniff', () => {
  it.each([
    [PNG, { kind: 'image', ext: 'png' }], [JPG, { kind: 'image', ext: 'jpg' }],
    [enc('GIF89a....'), { kind: 'image', ext: 'gif' }],
    [new Uint8Array([...enc('RIFF'), 1, 2, 3, 4, ...enc('WEBPVP8 ')]), { kind: 'image', ext: 'webp' }],
    [enc(SVG_OK), { kind: 'svg', ext: 'svg' }],
    [enc('\uFEFF<?xml version="1.0"?>\n<!-- c -->\n<!DOCTYPE svg PUBLIC "x" "y">\n<svg width="1"/>'), { kind: 'svg', ext: 'svg' }],
    [enc(LOTTIE), { kind: 'lottie', ext: 'json' }],
    [new Uint8Array([0, 1, 0, 0, 9, 9]), { kind: 'font', ext: 'ttf' }], [enc('OTTO....'), { kind: 'font', ext: 'otf' }],
    [enc('wOFF....'), { kind: 'font', ext: 'woff' }], [enc('wOF2....'), { kind: 'font', ext: 'woff2' }],
  ])('mengenali isi berkas', (bytes, expected) => {
    expect(sniff(bytes)).toEqual(expected);
  });

  it.each([
    ['teks biasa', enc('halo dunia')], ['json bukan lottie', enc('{"a":1}')], ['html', enc('<html><svg/></html>')],
    ['exe', new Uint8Array([0x4d, 0x5a, 0x90, 0])], ['terlalu pendek', new Uint8Array([1, 2])], ['skrip shell', enc('#!/bin/sh\nrm -rf /')],
  ])('menolak %s', (_n, bytes) => {
    expect(sniff(bytes)).toBeUndefined();
  });

  it('lottieHasExternalAssets: http/file/protokol-relatif ditandai; data: dan aset kosong aman', () => {
    const mk = (assets: unknown) => enc(JSON.stringify({ fr: 30, op: 1, layers: [], assets }));
    expect(lottieHasExternalAssets(mk([{ u: 'https://cdn/x/', p: 'a.png' }]))).toBe(true);
    expect(lottieHasExternalAssets(mk([{ p: 'http://evil/a.png' }]))).toBe(true);
    expect(lottieHasExternalAssets(mk([{ p: '//evil/a.png' }]))).toBe(true);
    expect(lottieHasExternalAssets(mk([{ p: 'file:///etc/passwd' }]))).toBe(true);
    expect(lottieHasExternalAssets(mk([{ u: '', p: 'data:image/png;base64,AAAA' }]))).toBe(false);
    expect(lottieHasExternalAssets(mk([]))).toBe(false);
    expect(lottieHasExternalAssets(enc('{"fr":30,"op":1,"layers":[]}'))).toBe(false);
  });
});

describe('AssetService', () => {
  let dir: string;
  let folder: string;
  let svc: AssetService;
  const thumbs = vi.fn(async () => new Uint8Array([9, 9, 9]));
  const warn = vi.fn();
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'gerak-asset-'));
    folder = join(dir, 'proyek');
    await mkdir(folder, { recursive: true });
    thumbs.mockClear();
    warn.mockClear();
    svc = createAssetService({
      folderOf: async (id) => {
        if (id !== 'p1') throw Object.assign(new Error('NOT_FOUND'), { code: 'NOT_FOUND' });
        return folder;
      },
      sanitizeSvg: sanitizeSvgInMain,
      makeThumbnail: thumbs,
      log: { warn },
    });
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));
  const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
  const write = async (name: string, data: Uint8Array | string) => {
    const p = join(dir, name);
    await writeFile(p, data);
    return p;
  };

  it('gambar: disalin ke assets/<sha256>.<ext> (ekstensi dari isi), AssetRef valid, thumbnail dibuat', async () => {
    const path = await write('foto-aneh.jpg', PNG); // isi PNG berekstensi .jpg
    const [r] = await svc.importFiles('p1', [path]);
    expect(r).toMatchObject({ ok: true, duplicate: false, ref: { kind: 'image', path: `assets/${sha(PNG)}.png`, sha256: sha(PNG), bytes: PNG.byteLength, name: 'foto-aneh.jpg' } });
    expect(new Uint8Array(await readFile(join(folder, `assets/${sha(PNG)}.png`)))).toEqual(PNG);
    expect(await readdir(join(folder, 'thumbs'))).toEqual([`asset-${sha(PNG)}.png`]);
  });

  it('DUPLIKAT: berkas sama (nama berbeda) tidak disalin dua kali dan id/path sama', async () => {
    const a = await write('a.png', PNG);
    const b = await write('salinan-b.png', PNG);
    const [first] = await svc.importFiles('p1', [a]);
    const [second] = await svc.importFiles('p1', [b]);
    expect(second).toMatchObject({ ok: true, duplicate: true });
    expect(first?.ok && second?.ok && first.ref.id === second.ref.id && first.ref.path === second.ref.path).toBe(true);
    expect((await readdir(join(folder, 'assets'))).filter((f) => !f.endsWith('.tmp'))).toHaveLength(1);
    expect(thumbs).toHaveBeenCalledTimes(1);
  });

  it('SVG berskrip/onload dibersihkan SEBELUM disimpan; hash dihitung dari isi bersih', async () => {
    const dirty = '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><rect id="ok" width="9" height="9"/></svg>';
    const [r] = await svc.importFiles('p1', [await write('jahat.svg', dirty)]);
    expect(r?.ok).toBe(true);
    if (!r?.ok) return;
    const stored = await readFile(join(folder, r.ref.path), 'utf8');
    expect(stored).not.toMatch(/script|onload|alert/i);
    expect(stored).toContain('id="ok"');
    expect(r.ref.sha256).toBe(sha(enc(stored)));
    expect(r.ref.bytes).toBe(enc(stored).byteLength);
    expect(thumbs).not.toHaveBeenCalled(); // SVG tidak dibuatkan thumbnail raster
  });

  it('dua SVG yang berbeda hanya pada bagian berbahaya → satu berkas (duplikat setelah sanitasi)', async () => {
    const a = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>';
    const b = '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><script>x()</script><rect width="1" height="1"/></svg>';
    const [r1] = await svc.importFiles('p1', [await write('a.svg', a)]);
    const [r2] = await svc.importFiles('p1', [await write('b.svg', b)]);
    expect(r1?.ok && r2?.ok && r2.duplicate && r1.ref.path === r2.ref.path).toBe(true);
  });

  it('sanitizer gagal (hasil bukan <svg>) → impor ditolak error.asset.unsafeSvg dan tidak ada berkas tertulis', async () => {
    const strict = createAssetService({ folderOf: async () => folder, sanitizeSvg: async () => { throw new Error('bukan svg'); } });
    expect(await strict.importBytes('p1', 'x.svg', enc(SVG_OK))).toEqual({ ok: false, name: 'x.svg', reason: 'error.asset.unsafeSvg' });
    expect(await readdir(folder)).toEqual([]);
  });

  it('lottie valid diterima; lottie dengan sumber luar ditolak; font diterima apa adanya', async () => {
    const lottie = await svc.importBytes('p1', 'anim.json', enc(LOTTIE));
    expect(lottie).toMatchObject({ ok: true, ref: { kind: 'lottie', path: expect.stringMatching(/^assets\/[0-9a-f]{64}\.json$/) } });
    const external = await svc.importBytes('p1', 'x.json', enc(JSON.stringify({ fr: 30, op: 1, layers: [], assets: [{ p: 'https://evil/a.png' }] })));
    expect(external).toEqual({ ok: false, name: 'x.json', reason: 'error.asset.lottieExternal' });
    const font = new Uint8Array([0, 1, 0, 0, 1, 2, 3, 4, 5]);
    expect(await svc.importBytes('p1', 'Kalam-Bold.ttf', font)).toMatchObject({ ok: true, ref: { kind: 'font', path: `assets/${sha(font)}.ttf`, name: 'Kalam-Bold.ttf' } });
  });

  it('jenis tak dikenal/berbahaya ditolak berdasarkan ISI, apa pun ekstensinya', async () => {
    for (const [name, data] of [['virus.png', enc('#!/bin/sh\nrm -rf /')], ['a.exe', new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 4])], ['rahasia.txt', enc('password=123')]] as const) {
      expect(await svc.importBytes('p1', name, data)).toEqual({ ok: false, name, reason: 'error.asset.unsupported' });
    }
    expect(await readdir(folder)).toEqual([]);
  });

  it('batas ukuran per jenis (SVG ≤ 2 MB)', async () => {
    const big = enc(`<svg xmlns="http://www.w3.org/2000/svg">${'<rect/>'.repeat(400_000)}</svg>`);
    expect(big.byteLength).toBeGreaterThan(2 * 1024 * 1024);
    expect(await svc.importBytes('p1', 'besar.svg', big)).toEqual({ ok: false, name: 'besar.svg', reason: 'error.asset.tooLarge' });
  });

  it('nama berkas dibersihkan: tanpa path, karakter kontrol, maks 200', async () => {
    const r = await svc.importBytes('p1', '../../etc/pa\u0000sswd/' + 'x'.repeat(300) + '.png', PNG);
    expect(r.ok && r.ref.name).toBe('x'.repeat(200));
    const r2 = await svc.importBytes('p1', 'C:\\Users\\a\\foto.png', PNG);
    expect(r2.ok && r2.ref.name).toBe('foto.png');
  });

  it('path: folder, symlink, dan berkas hilang ditolak per-berkas tanpa menggagalkan yang lain', async () => {
    const good = await write('bagus.png', PNG);
    const sub = join(dir, 'subfolder');
    await mkdir(sub);
    const link = join(dir, 'tautan.png');
    await symlink(good, link);
    const out = await svc.importFiles('p1', [sub, link, join(dir, 'hilang.png'), good]);
    expect(out.map((o) => (o.ok ? 'ok' : o.reason))).toEqual(['error.asset.notFile', 'error.asset.notFile', 'error.asset.readFailed', 'ok']);
  });

  it('proyek tidak ada → melempar (NOT_FOUND), tidak menulis apa pun', async () => {
    await expect(svc.importBytes('hantu', 'a.png', PNG)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(svc.importFiles('hantu', [])).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('thumbnail yang gagal tidak membatalkan impor', async () => {
    thumbs.mockRejectedValueOnce(new Error('decode gagal'));
    const r = await svc.importBytes('p1', 'a.png', PNG);
    expect(r.ok).toBe(true);
    expect(warn).toHaveBeenCalled();
  });

  it('tidak meninggalkan berkas .tmp', async () => {
    await svc.importBytes('p1', 'a.png', PNG);
    await svc.importBytes('p1', 'b.svg', enc(SVG_OK));
    const all = [...(await readdir(join(folder, 'assets'))), ...(await readdir(join(folder, 'thumbs')))];
    expect(all.filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });
});
