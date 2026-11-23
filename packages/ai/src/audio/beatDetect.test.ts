import { createEmptyProject } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import { wrapPcmAsWav } from '../tts/gemini';
import { detectBeatsFromWav, snapScenesToBeats } from './beatDetect';

/** Membuat fixture WAV PCM dengan dentuman periodik persis pada `bpm` tertentu. */
function makeClickTrackWav(bpm: number, durationSec = 8, sampleRate = 24_000): Buffer {
  const totalSamples = Math.floor(durationSec * sampleRate);
  const pcm = Buffer.alloc(totalSamples * 2);
  const periodSec = 60 / bpm;

  for (let b = 0; b * periodSec < durationSec; b++) {
    const startSample = Math.floor(b * periodSec * sampleRate);
    // Dentuman singkat 35 ms (frekuensi 120 Hz + peluruhan cepat)
    const burstLen = Math.floor(0.035 * sampleRate);
    for (let k = 0; k < burstLen && startSample + k < totalSamples; k++) {
      const env = 1 - k / burstLen;
      const val = Math.sin((2 * Math.PI * 120 * k) / sampleRate) * env * 0.85;
      pcm.writeInt16LE(Math.round(val * 32767), (startSample + k) * 2);
    }
  }
  return wrapPcmAsWav(pcm, sampleRate, 1, 16);
}

describe('Deteksi ketukan & sinkron musik (T-164)', () => {
  it('AC: mendeteksi BPM fixture musik 120 BPM dalam toleransi ±2 BPM', () => {
    const wav120 = makeClickTrackWav(120, 10);
    const map = detectBeatsFromWav(wav120, 30);
    expect(Math.abs(map.bpm - 120)).toBeLessThanOrEqual(2);
    expect(map.beats.length).toBeGreaterThanOrEqual(16);
  });

  it('AC: potong adegan menyelaraskan akhir adegan jatuh tepat ±1 frame dari ketukan', () => {
    const wav120 = makeClickTrackWav(120, 10);
    const map = detectBeatsFromWav(wav120, 30);
    const doc = createEmptyProject({ id: 'beat-sync', title: 'Beat', brief: 'x', aspect: '9:16', themeId: 'flat-2d' });
    doc.scenes = [
      { id: 's1', storyboardId: 'sb1', name: 'S1', recipe: 'quote-kinetic', durationInFrames: 82, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [], elements: [] },
      { id: 's2', storyboardId: 'sb2', name: 'S2', recipe: 'quote-kinetic', durationInFrames: 90, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [], elements: [] },
    ];

    snapScenesToBeats(doc, map.beats);
    const cutFrame = doc.scenes[0]!.durationInFrames;
    const minDist = Math.min(...map.beats.map((b) => Math.abs(b - cutFrame)));
    expect(minDist).toBeLessThanOrEqual(1);
  });
});
