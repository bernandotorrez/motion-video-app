import { describe, expect, it, vi } from 'vitest';
import { createEmptyProject, type CodeElementData, type SceneData } from '@gerak/scene-spec';
import { Settings } from '@gerak/ipc-contract';
import { createCodeSmokeTester, type RuntimeHandle } from './codeSmokeTester';

const project = createEmptyProject({ title: 't', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1, now: new Date('2026-01-01T00:00:00Z') });
const code = { id: 'kode', name: 'Kode', type: 'code', from: 10, duration: 60, mode: 'svg', source: 'return "";', a11yLabel: 'x', transform: { x: 0, y: 0, width: 100, height: 100 } } as unknown as CodeElementData;
const scene = (id: string) => ({ id, storyboardId: 'sb1', name: 's', recipe: 'object-spotlight', durationInFrames: 120, durationLocked: false, ambient: [], background: { kind: 'solid', color: '#000' }, elements: [code] }) as unknown as SceneData;

function fakeRuntime(fail?: (frame: number) => string | undefined) {
  const seeks: number[] = [];
  const loads: unknown[] = [];
  const handle: RuntimeHandle = {
    load: async (d) => void loads.push(d),
    seek: async (f) => {
      seeks.push(f);
      const msg = fail?.(f);
      if (msg) throw new Error(msg);
    },
    dispose: vi.fn(),
  };
  return { handle, seeks, loads };
}

describe('createCodeSmokeTester', () => {
  it('satu runtime dipakai ulang untuk beberapa adegan; frame uji = awal, tengah, akhir umur elemen', async () => {
    const rt = fakeRuntime();
    const open = vi.fn(async () => rt.handle);
    const tester = createCodeSmokeTester({ project, openHiddenRuntime: open });
    expect(await tester(scene('a'), code, 30)).toEqual({ ok: true });
    expect(await tester(scene('b'), code, 30)).toEqual({ ok: true });
    expect(open).toHaveBeenCalledTimes(1);
    expect(rt.seeks.slice(0, 3)).toEqual([10, 40, 69]);
    expect((rt.loads[0] as { scenes: SceneData[] }).scenes).toHaveLength(1);
    await tester.close();
    expect(rt.handle.dispose).toHaveBeenCalled();
  });

  it('galat runtime CODE_SCENE_TIMEOUT diterjemahkan ke phase + pesan', async () => {
    const rt = fakeRuntime((f) => (f === 40 ? "Error invoking remote method: CODE_SCENE_TIMEOUT: kode (draw): Cannot read properties of undefined (reading 'y')" : undefined));
    const tester = createCodeSmokeTester({ project, openHiddenRuntime: async () => rt.handle });
    expect(await tester(scene('a'), code, 30)).toEqual({ ok: false, phase: 'draw', message: "Cannot read properties of undefined (reading 'y')" });
  });

  it('galat lain (mis. jendela gagal dibuka) → phase draw dengan pesan apa adanya', async () => {
    const tester = createCodeSmokeTester({ project, openHiddenRuntime: async () => { throw new Error('jendela gagal'); } });
    expect(await tester(scene('a'), code, 30)).toEqual({ ok: false, phase: 'draw', message: 'jendela gagal' });
  });
});

describe('createCodeSmokeTester — konkurensi', () => {
  it('uji paralel diserialkan: load+seek satu adegan tidak diselingi adegan lain; galat tidak tertukar', async () => {
    const ops: string[] = [];
    let current = '';
    const handle: RuntimeHandle = {
      load: async (d) => {
        current = (d as unknown as { scenes: { id: string }[] }).scenes[0]!.id;
        ops.push(`load:${current}`);
        await new Promise((r) => setTimeout(r, 5));
      },
      seek: async (f) => {
        ops.push(`seek:${current}:${f}`);
        await new Promise((r) => setTimeout(r, 2));
        if (current === 'b' && f === 40) throw new Error('CODE_SCENE_TIMEOUT: kode (draw): boom b');
      },
      dispose: () => undefined,
    };
    const tester = createCodeSmokeTester({ project, openHiddenRuntime: async () => handle });
    const [ra, rb] = await Promise.all([tester(scene('a'), code, 30), tester(scene('b'), code, 30)]);
    expect(ra).toEqual({ ok: true });
    expect(rb).toEqual({ ok: false, phase: 'draw', message: 'boom b' });
    const firstB = ops.indexOf('load:b');
    expect(ops.slice(0, firstB).every((o) => o.includes(':a') || o === 'load:a')).toBe(true);
  });
});

describe('settings ai.codeScenes', () => {
  it('bawaan auto; settings lama tanpa kolom terbaca auto', () => {
    expect(Settings.parse({}).ai.codeScenes).toBe('auto');
    expect(Settings.parse({ ai: { provider: 'anthropic' } }).ai.codeScenes).toBe('auto');
  });
});
