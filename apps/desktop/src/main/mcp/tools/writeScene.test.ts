import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { warmIconSearch, type CodeSmokeTester, type LibraryItem } from '@gerak/ai';
import { createEmptyProject, lintSceneQuality, type ProjectDocumentData } from '@gerak/scene-spec';
import { ctxFor, fakeServices, textOf, type FakeOptions } from '../testing/fakeServices';
import { writeSceneTool } from './writeScene';

beforeAll(async () => {
  await warmIconSearch();
}, 60_000);

type Json = Record<string, unknown>;
const cinematic = JSON.parse(readFileSync(new URL('../../../../../../tests/fixtures/spec-v3-cinematic.json', import.meta.url), 'utf8')) as { scenes: Json[] };
/** Adegan emas fixture sinematik dalam bentuk keluaran model (tanpa kolom milik sistem). */
const goodScene = (): Json => {
  const { id: _id, storyboardId: _sb, generatedBy: _g, validation: _v, ...rest } = structuredClone(cinematic.scenes[0]!) as Json;
  void _id; void _sb; void _g; void _v;
  return rest;
};
const shape = (id: string, from: number): Json => ({ id, name: id, type: 'shape', shape: 'rect', from, depth: 0.2, transform: { x: 0, y: 0, width: 100, height: 100 }, fill: '$accent', enter: { preset: 'fade', duration: 20 } });
const frozenScene = (): Json => ({
  name: 'Membeku', recipe: 'object-spotlight', durationInFrames: 180, durationLocked: false, background: { kind: 'solid', color: '$bg' },
  ambient: [{ preset: 'particles-dust', intensity: 0.4 }, { preset: 'clouds-drift', intensity: 0.3 }],
  camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 180, x: 0, y: -10, zoom: 1.05 }] },
  elements: [shape('b1', 4), shape('b2', 10), shape('b3', 16), shape('b4', 22)],
});
const codeEl = (): Json => ({ id: 'kode', name: 'Gelombang', type: 'code', from: 0, depth: 0.2, mode: 'svg', a11yLabel: 'Gelombang biru', transform: { x: 0, y: 100, width: 600, height: 200 }, source: "return '<circle cx=\"5\" cy=\"5\" r=\"4\"/>';" });
const sb = (title = 'Pembuka', durationSec = 6) => ({ title, narration: 'Narasi singkat.', visualIntent: 'Kapal berlayar di laut malam', durationSec });

const baseProject = (withScene = false): ProjectDocumentData => {
  const d = createEmptyProject({ title: 'Uji', aspect: '9:16', themeId: 'cinematic-story', id: 'p1', seed: 1 });
  if (withScene) {
    d.storyboard = [{ id: 'sb0', order: 0, title: 'Lama', narration: '', visualIntent: 'x', targetDurationSec: 3, status: 'ready' } as never];
    d.scenes = [{ ...(structuredClone(cinematic.scenes[0]!) as object), id: 's0', storyboardId: 'sb0' } as never];
  }
  return d;
};
const setup = (opts: FakeOptions = {}, withScene = false, over = {}) => fakeServices({ docs: [baseProject(withScene)], ...opts }, over);
const write = (t: ReturnType<typeof setup>, input: Json) => writeSceneTool.run(writeSceneTool.input.parse({ projectId: 'p1', ...input }), ctxFor(t.services));
const saved = (t: ReturnType<typeof setup>) => t.store.docs.get('p1')!;
const parse = (r: { content: { type: string; text?: string }[] }) => JSON.parse((() => { const x = textOf(r as never); if (!x.startsWith('{')) throw new Error(x.slice(0, 1500)); return x; })()) as { sceneId: string; durationInFrames: number; warnings: string[]; fixes: number };

describe('gerak_write_scene', () => {
  it('adegan sah disimpan: generatedBy claude-code, durasi dari durationSec, status ready', async () => {
    const t = setup();
    const out = parse(await write(t, { storyboard: sb(), scene: goodScene() }));
    expect(out.durationInFrames).toBe(180);
    const doc = saved(t);
    expect(doc.scenes).toHaveLength(1);
    expect(doc.scenes[0]).toMatchObject({ id: out.sceneId, durationInFrames: 180, generatedBy: { provider: 'claude-code' } });
    expect(doc.storyboard[0]).toMatchObject({ title: 'Pembuka', targetDurationSec: 6, status: 'ready', order: 0 });
  });

  it('koreografi: adegan "membeku" disimpan tanpa peringatan quality-beats', async () => {
    const t = setup();
    const out = parse(await write(t, { storyboard: sb('Membeku', 6), scene: frozenScene() }));
    expect(out.sceneId).toBeTruthy();
    expect(lintSceneQuality(saved(t)).map((i) => i.rule)).not.toContain('quality-beats');
  });

  it('sceneId ada → id, indeks, dan jumlah adegan tetap; isi berganti. Tanpa sceneId dua kali → dua adegan', async () => {
    const t = setup();
    const first = parse(await write(t, { storyboard: sb('A'), scene: goodScene() }));
    const second = parse(await write(t, { storyboard: sb('B'), scene: goodScene() }));
    expect(saved(t).scenes.map((s) => s.id)).toEqual([first.sceneId, second.sceneId]);
    const replaced = parse(await write(t, { sceneId: first.sceneId, storyboard: sb('A baru', 7), scene: { ...goodScene(), name: 'Ganti' } }));
    expect(replaced.sceneId).toBe(first.sceneId);
    const doc = saved(t);
    expect(doc.scenes.map((s) => s.id)).toEqual([first.sceneId, second.sceneId]);
    expect(doc.scenes[0]).toMatchObject({ name: 'Ganti', durationInFrames: 210 });
    expect(doc.storyboard.find((x) => x.id === doc.scenes[0]!.storyboardId)).toMatchObject({ title: 'A baru', order: 0 });
    expect(doc.storyboard).toHaveLength(2);
  });

  it('sceneId tak dikenal → isError dengan id adegan yang sah; tidak ada yang tersimpan (Review Focus 1)', async () => {
    const t = setup({}, true);
    const r = await write(t, { sceneId: 'hantu', storyboard: sb(), scene: goodScene() });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('hantu');
    expect(textOf(r)).toContain('s0');
    expect(t.store.saves).toBe(0);
  });

  it('position: 0 menyisipkan adegan baru di depan', async () => {
    const t = setup({}, true);
    const out = parse(await write(t, { position: 0, storyboard: sb('Depan'), scene: goodScene() }));
    expect(saved(t).scenes.map((s) => s.id)).toEqual([out.sceneId, 's0']);
  });

  it('JSON salah skema → isError berisi daftar masalah dan proyek TIDAK berubah', async () => {
    const t = setup({}, true);
    const before = structuredClone(saved(t));
    const r = await write(t, { storyboard: sb(), scene: {} });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toMatch(/recipe|elements|name/);
    expect(saved(t)).toEqual(before);
    expect(t.store.saves).toBe(0);
  });

  it('illustration dengan source.request ditolak dengan petunjuk gerak_import_svg / libraryId', async () => {
    const t = setup();
    const scene = goodScene();
    (scene['elements'] as Json[]).push({ id: 'minta', name: 'Minta', type: 'illustration', from: 0, depth: 0.3, transform: { x: 0, y: 0, width: 300 }, source: { request: 'gunung berapi di senja hari' } });
    const r = await write(t, { storyboard: sb(), scene });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('gerak_import_svg');
    expect(textOf(r)).toContain('libraryId');
    expect(t.store.saves).toBe(0);
  });

  it('assetId yang tidak ada di proyek → isError yang menyebut id itu (Review Focus 1)', async () => {
    const t = setup();
    const scene = goodScene();
    (scene['elements'] as Json[]).push({ id: 'gambar', name: 'Gambar', type: 'illustration', from: 0, depth: 0.3, transform: { x: 0, y: 0, width: 300 }, source: { assetId: 'a-tidakada' } });
    const r = await write(t, { storyboard: sb(), scene });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('a-tidakada');
    expect(t.store.saves).toBe(0);
  });

  it('elemen code tanpa izin (Gratis atau dimatikan) ditolak dengan pesan Pro dan tidak disimpan', async () => {
    for (const opts of [{ pro: false, codeScenes: 'auto' as const }, { pro: true, codeScenes: 'off' as const }]) {
      const t = setup(opts);
      const scene = goodScene();
      (scene['elements'] as Json[]).push(codeEl());
      const r = await write(t, { storyboard: sb(), scene });
      expect(r.isError).toBe(true);
      expect(textOf(r)).toMatch(/Pro/);
      expect(t.store.saves).toBe(0);
    }
  });

  it('elemen code dengan izin: uji asap gagal → galat runtime dikembalikan, tidak disimpan; lolos → disimpan', async () => {
    const scene = () => ({ ...goodScene(), elements: [...(goodScene()['elements'] as Json[]), codeEl()] });
    const failing: CodeSmokeTester = async () => ({ ok: false, phase: 'draw', message: 'api.x is undefined' });
    const close = vi.fn(async () => undefined);
    const bad = setup({ pro: true }, false, { codeSmoke: () => Object.assign(failing, { close }) });
    const r = await write(bad, { storyboard: sb(), scene: scene() });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('api.x is undefined');
    expect(bad.store.saves).toBe(0);
    expect(close).toHaveBeenCalled();
    const passing: CodeSmokeTester = async () => ({ ok: true });
    const good = setup({ pro: true }, false, { codeSmoke: () => Object.assign(passing, { close: async () => undefined }) });
    const out = parse(await write(good, { storyboard: sb(), scene: scene() }));
    expect(saved(good).scenes.find((s) => s.id === out.sceneId)!.elements.some((e) => e.type === 'code')).toBe(true);
  });

  it('libraryId pustaka pengguna dimaterialisasi menjadi aset proyek (resolveUserLibraryRefs)', async () => {
    const item = { id: 'user/kapal-saya-12345678', kind: 'prop', tags: { id: ['kapal'], en: ['ship'] }, description: 'Kapal saya', parts: [{ id: 'sail-front' }] } as unknown as LibraryItem;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#00f"/></svg>';
    const t = setup({ userItems: [item], userSvg: { [item.id]: svg } });
    const scene = goodScene();
    (scene['elements'] as Json[]).push({ id: 'kapalku', name: 'Kapalku', type: 'illustration', from: 0, depth: 0.3, transform: { x: 0, y: 0, width: 300 }, source: { libraryId: item.id } });
    const out = parse(await write(t, { storyboard: sb(), scene }));
    const doc = saved(t);
    const el = doc.scenes.find((s) => s.id === out.sceneId)!.elements.find((e) => e.id === 'kapalku') as { source: Json };
    expect(el.source).toHaveProperty('assetId');
    expect(doc.assets.some((a) => a.id === el.source['assetId'])).toBe(true);
  });

  it('snapshot sesi: sekali per proyek per sesi, hanya untuk proyek yang sudah punya adegan', async () => {
    const withScenes = setup({}, true);
    await write(withScenes, { storyboard: sb('A'), scene: goodScene() });
    await write(withScenes, { storyboard: sb('B'), scene: goodScene() });
    expect(withScenes.store.snapshots).toEqual(['p1']);
    const empty = setup();
    await write(empty, { storyboard: sb('A'), scene: goodScene() });
    await write(empty, { storyboard: sb('B'), scene: goodScene() });
    expect(empty.store.snapshots).toEqual([]);
  });

  it('batas masukan: durationSec 0 dan 121 ditolak skema; JSON adegan > 200 KB ditolak dengan pesan', async () => {
    expect(writeSceneTool.input.safeParse({ projectId: 'p1', storyboard: sb('x', 0), scene: {} }).success).toBe(false);
    expect(writeSceneTool.input.safeParse({ projectId: 'p1', storyboard: sb('x', 121), scene: {} }).success).toBe(false);
    const t = setup();
    const huge = { ...goodScene(), name: 'x'.repeat(250_000) };
    const r = await write(t, { storyboard: sb(), scene: huge });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toMatch(/200 ?KB/);
    expect(t.store.saves).toBe(0);
  });

  it('projectId tak dikenal → isError jelas', async () => {
    const t = setup();
    const r = await writeSceneTool.run(writeSceneTool.input.parse({ projectId: 'hantu', storyboard: sb(), scene: goodScene() }), ctxFor(t.services));
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('hantu');
  });
});
