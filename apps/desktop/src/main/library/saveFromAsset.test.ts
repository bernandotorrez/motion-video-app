import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryIllustrationCache } from '@gerak/ai';
import { createEmptyProject, type AssetRefData, type ProjectDocumentData } from '@gerak/scene-spec';
import { afterEach, describe, expect, it } from 'vitest';
import { saveFromAsset } from './saveFromAsset';
import { createUserLibrary } from './userLibrary';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><g id="part-flag"/></svg>';
const dirs: string[] = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'gerak-sfa-'));
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function setup(assets: Partial<AssetRefData>[]) {
  const folder = tmp();
  mkdirSync(join(folder, 'assets'));
  writeFileSync(join(folder, 'assets', 'kapal.svg'), SVG);
  const doc: ProjectDocumentData = { ...createEmptyProject({ title: 'P', aspect: '9:16', themeId: 'flat-2d', id: 'p1' }), assets: assets.map((a, i) => ({ id: `a${i}`, kind: 'svg', path: 'assets/kapal.svg', sha256: 'a'.repeat(64), bytes: SVG.length, ...a })) as AssetRefData[] };
  const library = createUserLibrary({ dir: tmp() });
  const cache = createMemoryIllustrationCache();
  const deps = { projects: { open: async () => doc, folderOf: async () => folder }, library, cache };
  return { deps, library, cache, folder };
}

describe('saveFromAsset', () => {
  it('SVG impor + deskripsi → tersimpan sebagai source "import"', async () => {
    const { deps, library } = setup([{ name: 'kapal.svg' }]);
    const r = await saveFromAsset(deps, { projectId: 'p1', assetId: 'a0', description: 'Kapal layar kayu', tags: ['nusantara'] });
    expect(r).toMatchObject({ source: 'import', description: 'Kapal layar kayu', parts: ['flag'] });
    expect(r.tags).toEqual(expect.arrayContaining(['nusantara', 'kapal', 'ship']));
    expect((await library.entries()).map((e) => e.id)).toEqual([r.id]);
  });

  it('aset hasil AI (ai-<kunci>.svg) memakai deskripsi asli dari cache ilustrasi dan model penggambarnya', async () => {
    const { deps, cache } = setup([{ name: 'ai-abcdef0123456789abcdef01.svg' }]);
    await cache.set('abcdef0123456789abcdef01', { svg: SVG, viewBox: [0, 0, 10, 10], parts: [], model: 'claude-sonnet-5-5', description: 'Kapal jong Nusantara' });
    const r = await saveFromAsset(deps, { projectId: 'p1', assetId: 'a0' });
    expect(r).toMatchObject({ source: 'ai', description: 'Kapal jong Nusantara' });
  });

  it('SVG impor tanpa deskripsi → needsDescription; aset tak ada → NOT_FOUND; bukan svg → VALIDATION', async () => {
    const { deps } = setup([{ name: 'kapal.svg' }, { kind: 'image', path: 'assets/x.png' }]);
    await expect(saveFromAsset(deps, { projectId: 'p1', assetId: 'a0' })).rejects.toMatchObject({ userMessage: 'error.library.needsDescription' });
    await expect(saveFromAsset(deps, { projectId: 'p1', assetId: 'nope', description: 'abc' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(saveFromAsset(deps, { projectId: 'p1', assetId: 'a1', description: 'abc' })).rejects.toMatchObject({ userMessage: 'error.library.notSvg' });
  });

  it('path aset yang mencoba keluar dari folder proyek ditolak (FORBIDDEN)', async () => {
    const { deps } = setup([{ path: '../../../etc/passwd' as never, name: 'x.svg' }]);
    await expect(saveFromAsset(deps, { projectId: 'p1', assetId: 'a0', description: 'abc' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('berkas aset hilang dari disk → NOT_FOUND', async () => {
    const { deps } = setup([{ path: 'assets/hilang.svg', name: 'h.svg' }]);
    await expect(saveFromAsset(deps, { projectId: 'p1', assetId: 'a0', description: 'abc' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
