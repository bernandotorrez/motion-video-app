import type { SceneData, TransitionData } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import { buildTimeline, resolveFrame } from './resolve';

/** Hanya properti yang dipakai resolver; cukup untuk menguji logika waktu. */
const scene = (id: string, durationInFrames: number, transitionIn?: TransitionData): SceneData =>
  ({ id, durationInFrames, ...(transitionIn ? { transitionIn } : {}) }) as unknown as SceneData;
const doc = (...scenes: SceneData[]) => ({ scenes });

describe('batas adegan', () => {
  const d = doc(scene('a', 30), scene('b', 20), scene('c', 50));

  it('indeks waktu kumulatif', () => {
    expect(buildTimeline(d)).toEqual({ starts: [0, 30, 50], total: 100 });
  });

  it.each([
    [0, 0, 0],
    [29, 0, 29],
    [30, 1, 0], // frame pertama adegan kedua
    [49, 1, 19],
    [50, 2, 0],
    [99, 2, 49], // frame terakhir proyek
  ])('frame global %i → adegan %i, frame lokal %i', (frame, sceneIndex, sceneFrame) => {
    const r = resolveFrame(d, frame)!;
    expect(r.sceneIndex).toBe(sceneIndex);
    expect(r.sceneFrame).toBe(sceneFrame);
    expect(r.clamped).toBe(false);
  });

  it('frame di luar rentang dijepit ke ujung dan ditandai clamped', () => {
    expect(resolveFrame(d, -5)).toMatchObject({ frame: 0, sceneIndex: 0, sceneFrame: 0, clamped: true });
    expect(resolveFrame(d, 100)).toMatchObject({ frame: 99, sceneIndex: 2, sceneFrame: 49, clamped: true });
    expect(resolveFrame(d, 1e9)).toMatchObject({ frame: 99, clamped: true });
  });

  it('frame pecahan dibulatkan ke bawah secara bawaan, dan dipertahankan bila fractional: true', () => {
    expect(resolveFrame(d, 29.9)).toMatchObject({ sceneIndex: 0, sceneFrame: 29 });
    expect(resolveFrame(d, 29.25, undefined, { fractional: true })).toMatchObject({ frame: 29.25, sceneIndex: 0, sceneFrame: 29.25, clamped: false });
    expect(resolveFrame(d, 30.5, undefined, { fractional: true })).toMatchObject({ frame: 30.5, sceneIndex: 1, sceneFrame: 0.5, clamped: false });
  });

  it('sceneProgress 0 di awal dan 1 di frame terakhir adegan', () => {
    expect(resolveFrame(d, 0)!.sceneProgress).toBe(0);
    expect(resolveFrame(d, 29)!.sceneProgress).toBe(1);
    expect(resolveFrame(doc(scene('x', 1)), 0)!.sceneProgress).toBe(1); // adegan 1 frame
  });

  it('proyek tanpa adegan → undefined', () => {
    expect(resolveFrame(doc(), 0)).toBeUndefined();
  });

  it('pencarian biner sama dengan pencarian linear pada 500 adegan berdurasi acak', () => {
    const scenes = Array.from({ length: 500 }, (_, i) => scene(`s${i}`, 1 + ((i * 37) % 23)));
    const big = doc(...scenes);
    const index = buildTimeline(big);
    for (let f = 0; f < index.total; f += 7) {
      let expected = 0;
      while (expected + 1 < scenes.length && index.starts[expected + 1]! <= f) expected++;
      expect(resolveFrame(big, f, index)!.sceneIndex).toBe(expected);
    }
  });
});

describe('transisi', () => {
  const cross: TransitionData = { type: 'crossfade', duration: 12 };
  const d = doc(scene('a', 30), scene('b', 40, cross));

  it('tidak ada transisi di adegan tanpa transitionIn atau bertipe cut / durasi 0', () => {
    expect(resolveFrame(d, 10)!.transition).toBeUndefined();
    expect(resolveFrame(doc(scene('a', 30), scene('b', 40, { type: 'cut', duration: 12 })), 31)!.transition).toBeUndefined();
    expect(resolveFrame(doc(scene('a', 30), scene('b', 40, { type: 'crossfade', duration: 0 })), 31)!.transition).toBeUndefined();
  });

  it('progres 0 di frame pertama adegan masuk, naik linear, dan berhenti setelah durasinya', () => {
    expect(resolveFrame(d, 30)!.transition).toMatchObject({ type: 'crossfade', duration: 12, progress: 0 });
    expect(resolveFrame(d, 36)!.transition!.progress).toBeCloseTo(0.5);
    expect(resolveFrame(d, 41)!.transition!.progress).toBeCloseTo(11 / 12);
    expect(resolveFrame(d, 42)!.transition).toBeUndefined(); // frame ke-12 adegan b: transisi selesai
  });

  it('adegan keluar terus berjalan: frame lokalnya melewati durasinya (ambient tidak membeku)', () => {
    const t = resolveFrame(d, 33)!.transition!;
    expect(t.outgoing).toMatchObject({ sceneIndex: 0, sceneFrame: 33 }); // 30 + frame lokal 3
    expect(t.outgoing!.scene.id).toBe('a');
  });

  it('transisi lebih panjang dari adegan masuk dijepit ke durasi adegan', () => {
    const d2 = doc(scene('a', 30), scene('b', 8, { type: 'wipe', duration: 20, direction: 'left' }));
    const t = resolveFrame(d2, 37)!.transition!;
    expect(t.duration).toBe(8);
    expect(t.progress).toBeCloseTo(7 / 8);
    expect(t.direction).toBe('left');
  });

  it('adegan pertama bertransisi "dari warna" (tanpa adegan keluar), mis. dip-to-color', () => {
    const d3 = doc(scene('a', 30, { type: 'dip-to-color', duration: 12 }));
    const t = resolveFrame(d3, 3)!.transition!;
    expect(t.type).toBe('dip-to-color');
    expect(t.outgoing).toBeUndefined();
    expect(t.progress).toBeCloseTo(0.25);
  });

  it('matchElement diteruskan untuk match-cut', () => {
    const d4 = doc(scene('a', 30), scene('b', 30, { type: 'match-cut', duration: 10, matchElement: 'moon' }));
    expect(resolveFrame(d4, 31)!.transition!.matchElement).toBe('moon');
  });

  it('frame terakhir proyek tidak pernah berada di tengah transisi bila transisi lebih pendek dari adegan', () => {
    expect(resolveFrame(d, 69)!.transition).toBeUndefined();
  });
});
