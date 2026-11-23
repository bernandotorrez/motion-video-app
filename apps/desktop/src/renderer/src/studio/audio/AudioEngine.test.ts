import { createEmptyProject } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import { buildAudioSchedule, computeFrameEnvelope, hasActiveVoiceAt } from './AudioEngine';

describe('AudioPreviewEngine helpers (T-101)', () => {
  it('computeFrameEnvelope menghasilkan level 0 pada jeda senyap dan >0 saat ada gelombang suara', () => {
    const sampleRate = 24_000;
    const fps = 30;
    const totalFrames = 10;
    const samples = new Float32Array(sampleRate); // 1 detik
    // Hanya frame 2..4 punya sinyal
    const spf = sampleRate / fps;
    for (let i = Math.floor(2 * spf); i < Math.floor(5 * spf); i++) {
      samples[i] = 0.25 * Math.sin(i * 0.1);
    }
    const env = computeFrameEnvelope(samples, sampleRate, fps, totalFrames);
    expect(env[0]).toBe(0);
    expect(env[1]).toBe(0);
    expect(env[3]).toBeGreaterThan(0.3);
    expect(env[7]).toBe(0);
  });

  it('hasActiveVoiceAt & buildAudioSchedule memetakan klip VO, musik, dan SFX ke detik tepat', () => {
    const doc = createEmptyProject({ title: 'Audio', aspect: '16:9', themeId: 'flat-2d' });
    doc.scenes = [
      { id: 'sc1', storyboardId: 'sb1', name: 'S1', recipe: 'hero-landscape-title', durationInFrames: 90, durationLocked: false, background: { kind: 'solid', color: '#000' }, ambient: [], elements: [] },
      { id: 'sc2', storyboardId: 'sb2', name: 'S2', recipe: 'hero-landscape-title', durationInFrames: 60, durationLocked: false, background: { kind: 'solid', color: '#000' }, ambient: [], elements: [] },
    ];
    doc.audio = {
      masterVolume: 1,
      voiceover: [{ sceneId: 'sc2', assetPath: 'assets/vo2.wav', durationInFrames: 60, voiceId: 'Kore' }],
      music: { assetPath: 'assets/bg.wav', volume: 0.25, fadeInFrames: 12, fadeOutFrames: 12, ducking: true },
      sfx: [{ id: 'x1', assetPath: 'assets/pop.wav', atFrame: 45, volume: 0.8 }],
    };

    const schedule = buildAudioSchedule(doc);
    expect(schedule).toHaveLength(3);
    expect(schedule[0]).toMatchObject({ kind: 'vo', startSec: 3, durationSec: 2 });
    expect(schedule[1]).toMatchObject({ kind: 'music', startSec: 0, volume: 0.25 });
    expect(schedule[2]).toMatchObject({ kind: 'sfx', startSec: 1.5, volume: 0.8 });
    expect(hasActiveVoiceAt([{ startSec: 3, endSec: 5 }], 3.5)).toBe(true);
    expect(hasActiveVoiceAt([{ startSec: 3, endSec: 5 }], 1.0)).toBe(false);
  });
});
