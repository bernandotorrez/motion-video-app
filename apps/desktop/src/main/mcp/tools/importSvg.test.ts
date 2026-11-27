import { describe, expect, it } from 'vitest';
import { createEmptyProject } from '@gerak/scene-spec';
import { ctxFor, fakeServices, textOf } from '../testing/fakeServices';
import { importSvgTool } from './importSvg';

const project = () => createEmptyProject({ title: 'p', aspect: '9:16', themeId: 'kids-cartoon', id: 'p1', seed: 1 });
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#f00"/></svg>';

describe('gerak_import_svg', () => {
  it('SVG sah → assetId + path, dan referensinya DISIMPAN di daftar aset proyek (agar bisa dirujuk adegan)', async () => {
    const { services, store } = fakeServices({ docs: [project()] });
    const r = await importSvgTool.run(importSvgTool.input.parse({ projectId: 'p1', name: 'matahari', svg: SVG }), ctxFor(services));
    const out = JSON.parse(textOf(r)) as { assetId: string; path: string };
    expect(out.assetId).toMatch(/^a-/);
    expect(out.path).toBe(`assets/${out.assetId}.svg`);
    expect(store.docs.get('p1')!.assets.map((a) => a.id)).toEqual([out.assetId]);
    // idempoten: mengimpor yang sama lagi tidak menggandakan
    await importSvgTool.run(importSvgTool.input.parse({ projectId: 'p1', name: 'matahari', svg: SVG }), ctxFor(services));
    expect(store.docs.get('p1')!.assets).toHaveLength(1);
  });

  it('SVG berbahaya (script / onload) ditolak dengan petunjuk dan tidak disimpan', async () => {
    const { services, store } = fakeServices({ docs: [project()] });
    const r = await importSvgTool.run(importSvgTool.input.parse({ projectId: 'p1', name: 'x', svg: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' }), ctxFor(services));
    expect(r.isError).toBe(true);
    expect(textOf(r)).toMatch(/script|unsafe|aman/i);
    expect(store.docs.get('p1')!.assets).toHaveLength(0);
  });

  it('projectId tak dikenal → isError jelas', async () => {
    const { services } = fakeServices({ docs: [project()] });
    const r = await importSvgTool.run(importSvgTool.input.parse({ projectId: 'hantu', name: 'x', svg: SVG }), ctxFor(services));
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('hantu');
  });

  it('svg kosong atau terlalu besar ditolak skema', () => {
    expect(importSvgTool.input.safeParse({ projectId: 'p1', name: 'x', svg: '' }).success).toBe(false);
    expect(importSvgTool.input.safeParse({ projectId: 'p1', name: 'x', svg: 'x'.repeat(500_001) }).success).toBe(false);
  });
});
