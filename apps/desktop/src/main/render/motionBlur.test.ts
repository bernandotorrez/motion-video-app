import { describe, expect, it } from 'vitest';
import { createEmptyProject } from '@gerak/scene-spec';
import { averageBgraBuffers, motionBlurForFrame, subFrameSamples } from './motionBlur';

function makeDoc(motionBlur?: { samples: 1 | 4 | 8; shutter: number }) {
  const doc = createEmptyProject({ title: 'Test', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  doc.scenes.push(
    {
      id: 's1',
      storyboardId: 'sb1',
      name: 'S1',
      recipe: 'hero-landscape-title',
      durationInFrames: 30,
      durationLocked: true,
      background: { kind: 'solid', color: '#000000' },
      ambient: [],
      elements: [],
      ...(motionBlur ? { look: { motionBlur } } : {}),
    },
    {
      id: 's2',
      storyboardId: 'sb2',
      name: 'S2',
      recipe: 'hero-landscape-title',
      durationInFrames: 20,
      durationLocked: true,
      background: { kind: 'solid', color: '#111111' },
      ambient: [],
      elements: [],
    },
  );
  return doc;
}

describe('motionBlur', () => {
  it('nonaktif pada preset draft/standard dan aktif (4 sampel) pada preset high', () => {
    const doc = makeDoc();
    expect(motionBlurForFrame(doc, 10, 'draft')).toEqual({ samples: 1, shutter: 0 });
    expect(motionBlurForFrame(doc, 10, 'standard')).toEqual({ samples: 1, shutter: 0 });
    expect(motionBlurForFrame(doc, 10, 'high')).toEqual({ samples: 4, shutter: 0.5 });
  });

  it('menghormati pengaturan look.motionBlur adegan (samples: 8 atau 1 untuk mematikan)', () => {
    expect(motionBlurForFrame(makeDoc({ samples: 8, shutter: 0.8 }), 10, 'high')).toEqual({ samples: 8, shutter: 0.8 });
    expect(motionBlurForFrame(makeDoc({ samples: 1, shutter: 0.5 }), 10, 'high')).toEqual({ samples: 1, shutter: 0 });
    expect(motionBlurForFrame(makeDoc({ samples: 4, shutter: 0 }), 10, 'high')).toEqual({ samples: 1, shutter: 0 });
  });

  it('menghasilkan N titik sub-frame terpusat dan menjepit di batas adegan agar tidak bocor lintas cut', () => {
    const doc = makeDoc({ samples: 4, shutter: 0.5 });
    expect(subFrameSamples(doc, 10, 'high')).toEqual([9.8125, 9.9375, 10.0625, 10.1875]);
    // Awal adegan kedua (frame 30): tidak boleh mundur ke adegan pertama (< 30).
    expect(subFrameSamples(doc, 30, 'high').every((f) => f >= 30)).toBe(true);
    // Akhir adegan pertama (frame 29): tidak boleh masuk adegan kedua (>= 30).
    expect(subFrameSamples(doc, 29, 'high').every((f) => f < 30)).toBe(true);
  });

  it('averageBgraBuffers: piksel diam tetap tajam persis sama, objek bergerak terbaur arah gerak', () => {
    // 4 piksel BGRA × 1 baris: piksel 0 diam (200), piksel 1..3 dilalui blok bergerak (255 pada sampel berbeda).
    const s0 = Buffer.from([200, 200, 200, 255, 255, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255]);
    const s1 = Buffer.from([200, 200, 200, 255, 0, 0, 0, 255, 255, 0, 0, 255, 0, 0, 0, 255]);
    const s2 = Buffer.from([200, 200, 200, 255, 0, 0, 0, 255, 255, 0, 0, 255, 0, 0, 0, 255]);
    const s3 = Buffer.from([200, 200, 200, 255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 0, 0, 255]);
    const avg = averageBgraBuffers([s0, s1, s2, s3]);
    // Piksel 0 (diam): persis sama.
    expect([...avg.subarray(0, 4)]).toEqual([200, 200, 200, 255]);
    // Jejak gerak terbaur pada piksel 1..3 (sekitar 64, 128, 64).
    expect(avg[4]).toBe(64);
    expect(avg[8]).toBe(128);
    expect(avg[12]).toBe(64);
    // Piksel yang tidak tersentuh tetap 0.
    expect(avg[5]).toBe(0);
  });
});
