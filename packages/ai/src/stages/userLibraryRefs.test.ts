import { describe, expect, it, vi } from 'vitest';
import type { SceneData } from '@gerak/scene-spec';
import { resolveUserLibraryRefs } from './userLibraryRefs';

const ill = (id: string, libraryId: string) => ({ id, type: 'illustration', name: id, from: 0, transform: { x: 0, y: 0 }, source: { libraryId } });
const scene = (elements: unknown[]) => ({ id: 's', storyboardId: 'sb', name: 'x', elements }) as unknown as SceneData;
const src = (s: SceneData, id: string) => {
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
  return find(s.elements);
};

describe('resolveUserLibraryRefs', () => {
  it('menyalin prop pengguna ke aset proyek sekali per id (termasuk dalam grup); id tema dan aset dibiarkan', async () => {
    const register = vi.fn(async () => ({ assetId: 'aset1' }));
    const svgOf = vi.fn(async () => '<svg/>');
    const input = scene([
      ill('a', 'user/kapal-12345678'),
      { id: 'g', type: 'group', name: 'g', from: 0, transform: { x: 0, y: 0 }, children: [ill('b', 'user/kapal-12345678')] },
      ill('c', 'cine/jong-ship'),
      { ...ill('d', 'x'), source: { assetId: 'sudah' } },
    ]);
    const before = structuredClone(input);
    const r = await resolveUserLibraryRefs(input, { svgOf, register });
    expect(input).toEqual(before);
    expect(svgOf).toHaveBeenCalledTimes(1);
    expect(register).toHaveBeenCalledWith('kapal-12345678.svg', '<svg/>');
    expect(src(r.scene, 'a')).toEqual({ assetId: 'aset1' });
    expect(src(r.scene, 'b')).toEqual({ assetId: 'aset1' });
    expect(src(r.scene, 'c')).toEqual({ libraryId: 'cine/jong-ship' });
    expect(src(r.scene, 'd')).toEqual({ assetId: 'sudah' });
    expect(r).toMatchObject({ resolved: 2, warnings: [] });
  });

  it('id yang sudah dihapus dari pustaka atau gagal disalin → dibiarkan + peringatan', async () => {
    const gone = await resolveUserLibraryRefs(scene([ill('a', 'user/hilang-00000000')]), { svgOf: async () => undefined, register: async () => ({ assetId: 'x' }) });
    expect(src(gone.scene, 'a')).toEqual({ libraryId: 'user/hilang-00000000' });
    expect(gone.warnings[0]).toMatch(/tidak ditemukan/);
    const fail = await resolveUserLibraryRefs(scene([ill('a', 'user/ada-11111111')]), { svgOf: async () => '<svg/>', register: async () => undefined });
    expect(src(fail.scene, 'a')).toEqual({ libraryId: 'user/ada-11111111' });
    expect(fail.warnings[0]).toMatch(/gagal disalin/);
  });

  it('tanpa referensi pengguna → adegan yang sama persis, tanpa memanggil apa pun', async () => {
    const svgOf = vi.fn();
    const plain = scene([ill('a', 'cine/jong-ship')]);
    const r = await resolveUserLibraryRefs(plain, { svgOf, register: vi.fn() });
    expect(r.scene).toBe(plain);
    expect(svgOf).not.toHaveBeenCalled();
  });
});
