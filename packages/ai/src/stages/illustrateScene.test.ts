import { describe, expect, it, vi } from 'vitest';
import type { SceneData } from '@gerak/scene-spec';
import { SAMPLE_LIBRARY } from '../library/__fixtures__/libraryIndex';
import { createLibraryIndex } from '../library/search';
import { AIError } from '../providers/errors';
import type { LLMProvider, StructuredResult } from '../providers/types';
import { ILLUSTRATE_GOOD, ILLUSTRATE_INPUT, ILLUSTRATE_UNSAFE } from './__fixtures__/illustrateCase';
import { createMemoryIllustrationCache, type IllustrationRecord } from './illustrate';
import { resolveIllustrationRequests, type IllustrateSceneOptions } from './illustrateScene';

const SHIP = 'Kapal jong Nusantara dengan dua layar anyaman dan bendera di puncak tiang';
const motion = (part: string) => ({ part, preset: 'sway', amplitude: 4, speed: 0.5 });
const el = (id: string, request: string, parts: string[] = [], size: { width?: number; height?: number } = { width: 560, height: 400 }) => ({
  id, type: 'illustration', name: id, from: 0, transform: { x: 0, y: 0, ...size }, source: { request }, ...(parts.length ? { partMotion: parts.map(motion) } : {}),
});
const sceneWith = (elements: unknown[]): SceneData => ({ id: 's1', storyboardId: 'sb1', name: 'Uji', recipe: 'object-spotlight', durationInFrames: 120, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [], elements }) as unknown as SceneData;

function setup(answer: Partial<StructuredResult> | Error = { data: ILLUSTRATE_GOOD }, over: Partial<IllustrateSceneOptions> = {}) {
  let calls = 0;
  const provider = {
    id: 'anthropic',
    structured: async (): Promise<StructuredResult> => {
      calls += 1;
      if (answer instanceof Error) throw answer;
      return { data: answer.data, rawText: '{}', usage: { input: 100, output: 400 }, stopReason: 'end_turn' };
    },
  } as unknown as LLMProvider;
  const registered: IllustrationRecord[] = [];
  const register = vi.fn(async (_name: string, record: IllustrationRecord) => {
    registered.push(record);
    return { assetId: `aset${registered.length}` };
  });
  const options: IllustrateSceneOptions = { theme: ILLUSTRATE_INPUT.theme, styleGuide: ILLUSTRATE_INPUT.styleGuide, cache: createMemoryIllustrationCache(), register, ...over };
  return { provider, options, register, calls: () => calls };
}
const source = (scene: SceneData, id: string) => {
  const find = (list: SceneData['elements']): unknown => {
    for (const e of list) {
      if (e.id === id) return (e as { source?: unknown }).source;
      if (e.type === 'group') {
        const hit = find(e.children);
        if (hit) return hit;
      }
    }
    return undefined;
  };
  return find(scene.elements);
};

describe('resolveIllustrationRequests', () => {
  it('menggambar tiap permintaan unik SEKALI, mengganti source jadi assetId (termasuk di dalam grup), adegan masukan utuh', async () => {
    const scene = sceneWith([
      el('kapal1', SHIP, ['part-sail-front', 'part-flag']),
      el('kapal2', SHIP.toUpperCase(), ['part-flag', 'part-sail-front']),
      { id: 'grup', type: 'group', name: 'g', from: 0, transform: { x: 0, y: 0 }, children: [el('kapal3', SHIP, ['part-sail-front', 'part-flag'], { width: 560, height: 400 })] },
      { id: 'teks', type: 'text', name: 't', from: 0, transform: { x: 0, y: 0 }, text: 'x' },
    ]);
    const before = structuredClone(scene);
    const s = setup();
    const r = await resolveIllustrationRequests(s.provider, scene, s.options);
    expect(scene).toEqual(before);
    expect(s.calls()).toBe(1);
    expect(s.register).toHaveBeenCalledTimes(1);
    for (const id of ['kapal1', 'kapal2', 'kapal3']) expect(source(r.scene, id)).toEqual({ assetId: 'aset1' });
    expect(r.scene.elements[3]).toEqual(scene.elements[3]);
    expect(r).toMatchObject({ drawn: 1, cached: 2, fallbacks: 0, failures: 0 });
    expect(r.usage.output).toBe(400);
    expect(r.warnings).toEqual([]);
  });

  it('cache lintas adegan: permintaan sama di adegan lain tidak memanggil API', async () => {
    const s = setup();
    await resolveIllustrationRequests(s.provider, sceneWith([el('a', SHIP, ['part-flag'])]), s.options);
    const again = await resolveIllustrationRequests(s.provider, sceneWith([el('b', SHIP, ['part-flag'])]), s.options);
    expect(s.calls()).toBe(1);
    expect(again).toMatchObject({ drawn: 0, cached: 1 });
    expect(again.usage.output).toBe(0);
  });

  it('gagal digambar → prop pustaka terdekat + peringatan; tanpa pustaka → permintaan dibiarkan + peringatan', async () => {
    const scene = sceneWith([el('a', SHIP, ['part-flag'])]);
    const lib = setup({ data: ILLUSTRATE_UNSAFE }, { library: createLibraryIndex(SAMPLE_LIBRARY) });
    const fb = await resolveIllustrationRequests(lib.provider, scene, lib.options);
    expect(source(fb.scene, 'a')).toEqual({ libraryId: 'kids/sailboat' });
    expect(fb).toMatchObject({ fallbacks: 1, drawn: 0 });
    expect(fb.warnings[0]).toMatch(/kids\/sailboat/);

    const none = setup({ data: ILLUSTRATE_UNSAFE });
    const left = await resolveIllustrationRequests(none.provider, scene, none.options);
    expect(source(left.scene, 'a')).toEqual({ request: SHIP });
    expect(left).toMatchObject({ failures: 1 });
    expect(left.warnings[0]).toMatch(/gagal dibuat/);
  });

  it('gagal menyimpan aset → elemen dibiarkan, peringatan jelas, tanpa melempar', async () => {
    const s = setup({ data: ILLUSTRATE_GOOD }, { register: async () => undefined });
    const r = await resolveIllustrationRequests(s.provider, sceneWith([el('a', SHIP, ['part-flag'])]), s.options);
    expect(source(r.scene, 'a')).toEqual({ request: SHIP });
    expect(r.failures).toBe(1);
    expect(r.warnings[0]).toMatch(/gagal disimpan/);
  });

  it('error penyedia dan pembatalan tidak melempar; tanpa permintaan → adegan yang sama persis', async () => {
    const scene = sceneWith([el('a', SHIP)]);
    const bad = setup(new AIError('RATE_LIMITED', 'x'));
    expect((await resolveIllustrationRequests(bad.provider, scene, bad.options)).failures).toBe(1);
    const c = new AbortController();
    c.abort();
    const cancelled = setup();
    const r = await resolveIllustrationRequests(cancelled.provider, scene, { ...cancelled.options, signal: c.signal });
    expect(cancelled.calls()).toBe(0);
    expect(source(r.scene, 'a')).toEqual({ request: SHIP });
    const plain = sceneWith([{ id: 't', type: 'text', name: 't', from: 0, transform: { x: 0, y: 0 }, text: 'x' }]);
    const same = await resolveIllustrationRequests(cancelled.provider, plain, cancelled.options);
    expect(same.scene).toBe(plain);
  });

  it('bentuk kotak elemen diteruskan sebagai rasio (peringatan letterbox bila jauh berbeda)', async () => {
    const s = setup();
    const r = await resolveIllustrationRequests(s.provider, sceneWith([el('a', SHIP, ['part-flag'], { width: 200, height: 400 })]), s.options);
    expect(r.warnings.join(' ')).toMatch(/letterboxed/);
  });
});
