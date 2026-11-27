import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { warmIconSearch, type CodeSmokeTester } from '@gerak/ai';
import { createEmptyProject, type ProjectDocumentData, type SceneData } from '@gerak/scene-spec';
import { ctxFor, fakeServices, textOf, type FakeOptions } from '../testing/fakeServices';
import { editSceneTool } from './editScene';

beforeAll(async () => {
  await warmIconSearch();
}, 60_000);

type Json = Record<string, unknown>;
const cinematic = JSON.parse(readFileSync(new URL('../../../../../../tests/fixtures/spec-v3-cinematic.json', import.meta.url), 'utf8')) as { scenes: SceneData[] };
const codeEl = { id: 'kode', name: 'Gelombang', type: 'code', from: 0, depth: 0.2, mode: 'svg', a11yLabel: 'Gelombang biru', transform: { x: 0, y: 100, width: 600, height: 200 }, source: "return '<circle cx=\"5\" cy=\"5\" r=\"4\"/>';" };

/** Proyek dengan dua adegan sah (s1, s2); `withCode` menambahkan elemen code ke s1. */
const project = (withCode = false): ProjectDocumentData => {
  const d = createEmptyProject({ title: 'Uji', aspect: '9:16', themeId: 'cinematic-story', id: 'p1', seed: 1 });
  for (const [i, id] of ['s1', 's2'].entries()) {
    const sc = structuredClone(cinematic.scenes[0]!);
    d.storyboard.push({ id: `sb${i}`, order: i, title: `Adegan ${id}`, narration: '', visualIntent: 'x', targetDurationSec: 6, status: 'ready' } as never);
    d.scenes.push({ ...sc, id, storyboardId: `sb${i}`, ...(withCode && i === 0 ? { elements: [...sc.elements, codeEl as never] } : {}) });
  }
  return d;
};
const setup = (opts: FakeOptions = {}, over = {}, withCode = false) => fakeServices({ docs: [project(withCode)], ...opts }, over);
const edit = (t: ReturnType<typeof setup>, input: Json) => editSceneTool.run(editSceneTool.input.parse({ projectId: 'p1', sceneId: 's1', ...input }), ctxFor(t.services));
const saved = (t: ReturnType<typeof setup>) => t.store.docs.get('p1')!;
const el = (doc: ProjectDocumentData, sceneId: string, id: string) => doc.scenes.find((s) => s.id === sceneId)!.elements.find((e) => e.id === id) as unknown as Json;
const size = (v: number) => ({ op: 'replace', path: '/scenes/@s1/elements/@title/style/size', valueJson: String(v) });

describe('gerak_edit_scene', () => {
  it('patch sah mengubah hanya elemen sasaran dan tersimpan', async () => {
    const t = setup();
    const before = structuredClone(saved(t));
    const r = await edit(t, { patch: [size(96)] });
    expect(r.isError).toBeFalsy();
    const doc = saved(t);
    expect((el(doc, 's1', 'title')['style'] as Json)['size']).toBe(96);
    expect(el(doc, 's1', 'moon')).toEqual(el(before, 's1', 'moon'));
    expect(doc.scenes[1]).toEqual(before.scenes[1]);
    expect(t.store.saves).toBe(1);
  });

  it('patch yang menyentuh adegan lain, storyboard atau meta ditolak tanpa perubahan', async () => {
    for (const path of ['/scenes/@s2/elements/@title/style/size', '/storyboard/@sb0/title', '/meta/title', '/scenes/@s1x/name', '/scenes/@s1/id', '/scenes/@s1/storyboardId']) {
      const t = setup();
      const r = await edit(t, { patch: [{ op: 'replace', path, valueJson: '"x"' }] });
      expect(r.isError, path).toBe(true);
      expect(textOf(r)).toContain('/scenes/@s1/');
      expect(t.store.saves).toBe(0);
    }
  });

  it('move/copy dengan from di luar adegan ditolak', async () => {
    const t = setup();
    const r = await edit(t, { patch: [{ op: 'copy', from: '/scenes/@s2/elements/@title', path: '/scenes/@s1/elements/-' }] });
    expect(r.isError).toBe(true);
    expect(t.store.saves).toBe(0);
  });

  it('patch yang membuat dokumen tidak valid → isError berisi masalah dan proyek tidak berubah', async () => {
    const t = setup();
    const before = structuredClone(saved(t));
    const r = await edit(t, { patch: [{ op: 'replace', path: '/scenes/@s1/elements/@title/style/size', valueJson: '"besar sekali"' }] });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toMatch(/size|VALIDATION|tidak valid/i);
    expect(saved(t)).toEqual(before);
    expect(t.store.saves).toBe(0);
  });

  it('id elemen yang tidak ada → isError yang menyebut id itu', async () => {
    const t = setup();
    const r = await edit(t, { patch: [{ op: 'replace', path: '/scenes/@s1/elements/@hantu/name', valueJson: '"x"' }] });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('hantu');
    expect(t.store.saves).toBe(0);
  });

  it('sceneId tak dikenal dan projectId tak dikenal → isError dengan id yang sah', async () => {
    const t = setup();
    const r1 = await edit(t, { sceneId: 'hantu', patch: [size(90)] });
    expect(r1.isError).toBe(true);
    expect(textOf(r1)).toContain('s1');
    const r2 = await editSceneTool.run(editSceneTool.input.parse({ projectId: 'nope', sceneId: 's1', patch: [size(90)] }), ctxFor(t.services));
    expect(r2.isError).toBe(true);
    expect(textOf(r2)).toContain('p1');
  });

  it('mengubah ilustrasi menjadi source.request ditolak (tak ada ilustrator di saluran ini) dan tidak tersimpan', async () => {
    const t = setup();
    const r = await edit(t, { patch: [{ op: 'replace', path: '/scenes/@s1/elements/@moon/source', valueJson: JSON.stringify({ request: 'bulan purnama di langit malam' }) }] });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('gerak_import_svg');
    expect(textOf(r)).toContain('moon');
    expect(t.store.saves).toBe(0);
  });

  it('skema: 201 operasi, patch kosong, dan op tak dikenal ditolak', () => {
    const ops = Array.from({ length: 201 }, () => size(90));
    expect(() => editSceneTool.input.parse({ projectId: 'p1', sceneId: 's1', patch: ops })).toThrow();
    expect(() => editSceneTool.input.parse({ projectId: 'p1', sceneId: 's1', patch: [] })).toThrow();
    expect(() => editSceneTool.input.parse({ projectId: 'p1', sceneId: 's1', patch: [{ op: 'explode', path: '/x' }] })).toThrow();
  });

  it('snapshot sesi dibuat tepat sekali pada edit pertama proyek berisi adegan', async () => {
    const t = setup();
    await edit(t, { patch: [size(90)] });
    await edit(t, { patch: [size(92)] });
    expect(t.store.snapshots).toEqual(['p1']);
  });

  it('mengubah source/props/mode elemen code tanpa izin ditolak; tanpa mengubah kode tetap boleh', async () => {
    for (const opts of [{ pro: false }, { pro: true, codeScenes: 'off' as const }]) {
      const t = setup(opts, {}, true);
      const r = await edit(t, { patch: [{ op: 'replace', path: '/scenes/@s1/elements/@kode/source', valueJson: JSON.stringify("return '<rect width=\"9\" height=\"9\"/>';") }] });
      expect(r.isError).toBe(true);
      expect(textOf(r)).toMatch(/Pro/);
      expect(t.store.saves).toBe(0);
      expect((await edit(t, { patch: [size(90)] })).isError).toBeFalsy();
    }
  });

  it('kode diubah dengan izin: uji asap gagal → ditolak; lolos → tersimpan', async () => {
    const patch = [{ op: 'replace', path: '/scenes/@s1/elements/@kode/source', valueJson: JSON.stringify("return '<rect width=\"9\" height=\"9\"/>';") }];
    const close = vi.fn(async () => undefined);
    const failing: CodeSmokeTester = async () => ({ ok: false, phase: 'draw', message: 'api.x is undefined' });
    const bad = setup({ pro: true }, { codeSmoke: () => Object.assign(failing, { close }) }, true);
    const r = await edit(bad, { patch });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('api.x is undefined');
    expect(bad.store.saves).toBe(0);
    expect(close).toHaveBeenCalled();
    const passing: CodeSmokeTester = async () => ({ ok: true });
    const good = setup({ pro: true }, { codeSmoke: () => Object.assign(passing, { close }) }, true);
    expect((await edit(good, { patch })).isError).toBeFalsy();
    expect(JSON.stringify(saved(good))).toContain('rect width');
  });
});
