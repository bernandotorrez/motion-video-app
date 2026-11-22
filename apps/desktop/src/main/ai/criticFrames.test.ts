import { createEmptyProject } from '@gerak/scene-spec';
import { describe, expect, it, vi } from 'vitest';
import { createCriticFrameRenderer, criticFrameSize } from './criticFrames';

describe('criticFrames', () => {
  it('menghitung tinggi genap dari rasio proyek pada lebar target', () => {
    const doc916 = createEmptyProject({ id: 'p1', title: 'T', brief: 'b', aspect: '9:16', themeId: 'kids-cartoon' });
    expect(criticFrameSize(doc916, 540)).toEqual({ width: 540, height: 960 });

    const docOdd = { ...doc916, settings: { ...doc916.settings, width: 1000, height: 999 } };
    const size = criticFrameSize(docOdd, 540);
    expect(size.width).toBe(540);
    expect(size.height % 2).toBe(0);
  });

  it('memuat dokumen satu kali, melompat ke tiap frame, mengambil PNG, dan menutup jendela walau gagal', async () => {
    const load = vi.fn(async () => undefined);
    const seek = vi.fn<(frame: number) => Promise<void>>(async () => undefined);
    const capturePng = vi.fn(async () => Buffer.from('PNG-OK'));
    const dispose = vi.fn();

    const renderer = createCriticFrameRenderer(async () => ({ load, seek, capturePng, dispose }));
    const doc = createEmptyProject({ id: 'p1', title: 'T', brief: 'b', aspect: '9:16', themeId: 'kids-cartoon' });
    const out = await renderer(doc, [10, 50, 90], 540);

    expect(out).toHaveLength(3);
    expect(load).toHaveBeenCalledTimes(1);
    expect(seek.mock.calls.map((c) => c[0])).toEqual([10, 50, 90]);
    expect(capturePng).toHaveBeenCalledTimes(3);
    expect(dispose).toHaveBeenCalledTimes(1);

    // Gagal di tengah → jendela tetap ditutup.
    dispose.mockClear();
    const failing = createCriticFrameRenderer(async () => ({
      load,
      seek: async () => {
        throw new Error('seek gagal');
      },
      capturePng,
      dispose,
    }));
    await expect(failing(doc, [10], 540)).rejects.toThrow('seek gagal');
    expect(dispose).toHaveBeenCalledTimes(1);
  });
});
