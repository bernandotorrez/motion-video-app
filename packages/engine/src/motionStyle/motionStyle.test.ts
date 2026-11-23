import type { SceneElementData } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import { elementState } from '../animate/element';
import { MOTION_STYLE_PRESETS } from './presets';
import { mergeMotionStyles, resolveEffectiveMotionStyle, vibeToMotionStyle } from './map';

const baseEl: SceneElementData = {
  id: 'el1',
  type: 'shape',
  shape: 'rect',
  name: 'Kotak',
  from: 0,
  fill: '#ffffff',
  transform: { x: 100, y: 100, width: 100, height: 100 },
  enter: { preset: 'fade', duration: 20, easing: 'linear' },
};

describe('Engine Gaya Gerak (T-161)', () => {
  it('AC tabel: Tempo 0 vs 100 mengubah durasi entrance 1.4x <-> 0.6x; Texture 0 mematikan grain', () => {
    const slow = vibeToMotionStyle({ energy: 50, mood: 50, tempo: 0, camera: 50, density: 50, texture: 0 });
    const mid = vibeToMotionStyle({ energy: 50, mood: 50, tempo: 50, camera: 50, density: 50, texture: 50 });
    const fast = vibeToMotionStyle({ energy: 50, mood: 50, tempo: 100, camera: 50, density: 50, texture: 100 });

    expect(slow.enterDurationScale).toBe(1.4);
    expect(slow.grainFactor).toBe(0);
    expect(mid.enterDurationScale).toBe(1.0);
    expect(mid.grainFactor).toBe(1.0);
    expect(fast.enterDurationScale).toBe(0.6);
    expect(fast.grainFactor).toBe(2.0);
  });

  it('6 preset lengkap dan merge proyek -> adegan -> elemen memprioritaskan cakupan paling spesifik', () => {
    expect(MOTION_STYLE_PRESETS).toHaveLength(6);
    const proj = { presetId: 'calm', vibe: MOTION_STYLE_PRESETS[0]!.vibe };
    const scene = { presetId: 'snappy', vibe: MOTION_STYLE_PRESETS[2]!.vibe };
    const merged = mergeMotionStyles(proj, scene, undefined);
    expect(merged?.presetId).toBe('snappy');
    const eff = resolveEffectiveMotionStyle(proj, scene, undefined);
    expect(eff?.enterDurationScale).toBeCloseTo(1.4 - 0.95 * 0.8, 3);
  });

  it('deterministik pada elementState: Tempo 0 (1.4x = 28f) vs Tempo 100 (0.6x = 12f)', () => {
    const slow = vibeToMotionStyle({ energy: 50, mood: 50, tempo: 0, camera: 50, density: 50, texture: 50 });
    const fast = vibeToMotionStyle({ energy: 50, mood: 50, tempo: 100, camera: 50, density: 50, texture: 50 });

    // Pada frame 14: fast (durasi efektif 12) sudah selesai enterProgress = 1, slow (durasi 28) masih setengah (0.5).
    const sSlowA = elementState(baseEl, { frame: 14, sceneDuration: 90, fps: 30, seed: 1, motionStyle: slow });
    const sSlowB = elementState(baseEl, { frame: 14, sceneDuration: 90, fps: 30, seed: 1, motionStyle: slow });
    const sFast = elementState(baseEl, { frame: 14, sceneDuration: 90, fps: 30, seed: 1, motionStyle: fast });

    expect(sSlowA).toEqual(sSlowB);
    expect(sSlowA.enterProgress).toBeCloseTo(0.5, 4);
    expect(sFast.enterProgress).toBe(1);
  });
});
