import { describe, expect, it } from 'vitest';
import { buildTimelineCaptions, segmentWordsIntoCues } from './captions';
import { createEmptyProject } from '@gerak/scene-spec';

describe('segmentWordsIntoCues & buildTimelineCaptions (T-103)', () => {
  it('memecah cue pada batas maxWordsPerLine, jeda panjang, atau akhir kalimat', () => {
    const words = [
      { text: 'Langit', startFrame: 0, endFrame: 10 },
      { text: 'sore.', startFrame: 10, endFrame: 22 },
      { text: 'Awan', startFrame: 24, endFrame: 32 },
      { text: 'putih', startFrame: 32, endFrame: 42 },
      { text: 'lembut', startFrame: 42, endFrame: 52 },
      { text: 'mengalir', startFrame: 52, endFrame: 66 },
    ];
    const cues = segmentWordsIntoCues(words, { maxWordsPerLine: 3, sceneId: 's1', offsetFrames: 30 });
    expect(cues).toHaveLength(3);
    expect(cues[0]).toMatchObject({ text: 'Langit sore.', startFrame: 30, endFrame: 52 });
    expect(cues[1]).toMatchObject({ text: 'Awan putih lembut', startFrame: 54, endFrame: 82 });
    expect(cues[2]).toMatchObject({ text: 'mengalir', startFrame: 82, endFrame: 96 });
  });

  it('override manual menggantikan segmen otomatis yang tumpang tindih di timeline global', () => {
    const doc = createEmptyProject({ title: 'Test', aspect: '16:9', themeId: 'flat-2d' });
    doc.captions.enabled = true;
    doc.captions.style.maxWordsPerLine = 5;
    doc.scenes = [
      { id: 'sc1', storyboardId: 'sb1', name: 'S1', recipe: 'hero-landscape-title', durationInFrames: 90, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [], elements: [] },
      { id: 'sc2', storyboardId: 'sb2', name: 'S2', recipe: 'hero-landscape-title', durationInFrames: 90, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [], elements: [] },
    ];
    doc.audio.voiceover = [
      { sceneId: 'sc1', assetPath: 'assets/vo1.wav', durationInFrames: 90, voiceId: 'Kore', words: [{ text: 'Halo', startFrame: 0, endFrame: 20 }] },
      { sceneId: 'sc2', assetPath: 'assets/vo2.wav', durationInFrames: 90, voiceId: 'Kore', words: [{ text: 'Dunia', startFrame: 0, endFrame: 20 }] },
    ];
    doc.captions.overrides = [{ startFrame: 90, endFrame: 120, text: 'Dunia Baru (diedit)' }];

    const cues = buildTimelineCaptions(doc.audio, doc.captions, doc.scenes);
    expect(cues).toHaveLength(2);
    expect(cues[0]?.text).toBe('Halo');
    expect(cues[1]?.text).toBe('Dunia Baru (diedit)');
    expect(cues[1]?.startFrame).toBe(90);
  });
});
