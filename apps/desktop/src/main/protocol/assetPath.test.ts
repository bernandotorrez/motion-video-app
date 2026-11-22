import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { resolveAssetPath } from './assetPath';

let root: string;
let outside: string;
let roots: Map<string, string>;

beforeAll(() => {
  const base = mkdtempSync(join(tmpdir(), 'gerak-asset-'));
  root = join(base, 'proyek-a');
  outside = join(base, 'rahasia');
  mkdirSync(join(root, 'assets'), { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(root, 'assets', 'gambar.png'), 'png');
  writeFileSync(join(root, 'project.json'), '{}');
  writeFileSync(join(outside, 'kunci.txt'), 'rahasia');
  symlinkSync(outside, join(root, 'tautan-keluar')); // symlink yang menunjuk ke luar root
  roots = new Map([['p1', root]]);
});

const ok = (url: string) => resolveAssetPath(url, roots);

describe('resolveAssetPath', () => {
  it('berkas valid di dalam root dilayani', () => {
    const r = ok('gerak-asset://p1/assets/gambar.png');
    expect(r).toMatchObject({ ok: true });
    expect(r.ok && r.file.endsWith('/assets/gambar.png')).toBe(true);
  });

  it.each([
    ['gerak-asset://p1/../rahasia/kunci.txt', 'dinormalkan parser URL → tetap di dalam root → tidak ada'],
    ['gerak-asset://p1/..%2frahasia%2fkunci.txt', 'encoded slash'],
    ['gerak-asset://p1/%2e%2e/rahasia/kunci.txt', 'dot-dot ter-encode'],
    ['gerak-asset://p1/assets/..%2f..%2frahasia%2fkunci.txt', 'traversal bertingkat'],
    ['gerak-asset://p1/assets%5c..%5c..%5crahasia', 'backslash'],
    ['gerak-asset://p1/project.json%00.png', 'byte null'],
  ])('menolak %s (%s)', (url) => {
    const r = ok(url);
    expect(r.ok).toBe(false);
    if (!r.ok) expect([403, 404]).toContain(r.status);
  });

  it('encoded slash (..%2f) dijawab 403 karena baru terlihat setelah decode', () => {
    expect(ok('gerak-asset://p1/..%2frahasia%2fkunci.txt')).toMatchObject({ ok: false, status: 403 });
    expect(ok('gerak-asset://p1/assets/..%2f..%2frahasia%2fkunci.txt')).toMatchObject({ ok: false, status: 403 });
  });

  it('dot-dot ter-encode (%2e%2e) dinormalkan parser URL sehingga tak pernah bisa keluar root', () => {
    // Parser WHATWG mengubah `/%2e%2e/rahasia/kunci.txt` menjadi `/rahasia/kunci.txt` (di dalam root).
    const r = ok('gerak-asset://p1/%2e%2e/rahasia/kunci.txt');
    expect(r.ok).toBe(false);
    expect(r).toMatchObject({ status: 404 });
  });

  it('symlink yang keluar dari root ditolak', () => {
    expect(ok('gerak-asset://p1/tautan-keluar/kunci.txt')).toMatchObject({ ok: false, status: 403 });
  });

  it('root tidak dikenal, berkas tidak ada, folder, dan path kosong → 404', () => {
    expect(ok('gerak-asset://lain/project.json')).toMatchObject({ ok: false, status: 404 });
    expect(ok('gerak-asset://p1/tidak-ada.png')).toMatchObject({ ok: false, status: 404 });
    expect(ok('gerak-asset://p1/assets')).toMatchObject({ ok: false, status: 404 });
    expect(ok('gerak-asset://p1/')).toMatchObject({ ok: false, status: 404 });
  });

  it('skema salah atau URL rusak → 400', () => {
    expect(ok('https://p1/project.json')).toMatchObject({ ok: false, status: 400 });
    expect(ok('bukan url')).toMatchObject({ ok: false, status: 400 });
  });
});
