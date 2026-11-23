import { createEmptyProject } from '@gerak/scene-spec';
import { describe, expect, it, vi } from 'vitest';
import { runVoiceStage } from './voice';
import type { TtsProvider } from '../tts/types';

describe('runVoiceStage (T-100)', () => {
  it('mensintesis paralel maks 3, mengatur durasi ceil((audio+0.4)*fps) kecuali durationLocked, serta mengisi words', async () => {
    let active = 0;
    let peak = 0;
    const provider: TtsProvider = {
      id: 'gemini',
      listVoices: async () => [],
      testKey: async () => ({ ok: true }),
      synthesize: vi.fn(async (req) => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 15));
        active -= 1;
        return {
          audio: Buffer.from('WAV'),
          mime: 'audio/wav' as const,
          durationSec: 2.5,
          words: [
            { word: req.text.split(' ')[0] ?? 'Satu', startSec: 0, endSec: 1.0 },
            { word: 'Dua', startSec: 1.1, endSec: 2.5 },
          ],
        };
      }),
    };

    const doc = createEmptyProject({ title: 'Demo Voice', aspect: '16:9', themeId: 'flat-2d' });
    doc.storyboard = [
      { id: 'sb1', order: 0, title: 'S1', narration: 'Narasi satu', visualIntent: 'v1', targetDurationSec: 5, status: 'ready' },
      { id: 'sb2', order: 1, title: 'S2', narration: 'Narasi dua', visualIntent: 'v2', targetDurationSec: 5, status: 'ready' },
      { id: 'sb3', order: 2, title: 'S3', narration: '', visualIntent: 'v3', targetDurationSec: 4, status: 'ready' },
      { id: 'sb4', order: 3, title: 'S4', narration: 'Narasi empat', visualIntent: 'v4', targetDurationSec: 5, status: 'ready' },
      { id: 'sb5', order: 4, title: 'S5', narration: 'Narasi lima', visualIntent: 'v5', targetDurationSec: 5, status: 'ready' },
    ];
    doc.scenes = [
      { id: 'sc1', storyboardId: 'sb1', name: 'S1', recipe: 'hero-landscape-title', durationInFrames: 150, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [], elements: [] },
      { id: 'sc2', storyboardId: 'sb2', name: 'S2', recipe: 'hero-landscape-title', durationInFrames: 200, durationLocked: true, background: { kind: 'solid', color: '#000000' }, ambient: [], elements: [] },
    ];

    const res = await runVoiceStage({
      doc,
      provider,
      voiceId: 'Kore',
      saveAudioAsset: async (id) => `assets/vo-${id}.wav`,
      measureDurationSec: async () => 2.5,
    });

    expect(res.synthesizedCount).toBe(4);
    expect(res.skippedCount).toBe(1);
    expect(peak).toBeLessThanOrEqual(3);
    // (2.5 + 0.4) * 30 = 87 frame
    expect(res.doc.scenes[0]!.durationInFrames).toBe(87);
    // sc2 durationLocked = true: durasi tetap 200!
    expect(res.doc.scenes[1]!.durationInFrames).toBe(200);
    expect(res.doc.audio.voiceover).toHaveLength(4);
    expect(res.doc.audio.voiceover[0]!.words).toHaveLength(2);
  });
});
