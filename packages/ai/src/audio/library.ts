import { wrapPcmAsWav } from '../tts/gemini';

export interface BuiltinMusicTrack {
  id: string;
  title: { id: string; en: string };
  mood: string;
  bpm: number;
  durationSec: number;
  license: 'CC0-1.0';
  attribution: string;
  baseMidi: number;
  chords: readonly number[][];
}

export interface BuiltinSfxItem {
  id: string;
  title: { id: string; en: string };
  category: 'whoosh' | 'pop' | 'chime' | 'click' | 'impact' | 'riser';
  durationSec: number;
  license: 'CC0-1.0';
  attribution: string;
  freqStart: number;
  freqEnd: number;
  waveform: 'sine' | 'triangle' | 'noise';
}

export const CC0_ATTRIBUTION = 'Gerak Studio Procedural CC0 Audio Library (CC0-1.0 Universal Public Domain Dedication)';

/** 10 trek musik CC0 sesuai daftar `musicMoods` tema (T-105). */
export const MUSIC_LIBRARY: readonly BuiltinMusicTrack[] = [
  { id: 'cerah-pagi', title: { id: 'Cerah Pagi', en: 'Bright Morning' }, mood: 'cerah', bpm: 112, durationSec: 8, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, baseMidi: 60, chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]] },
  { id: 'inspiratif-langit', title: { id: 'Langkah Inspiratif', en: 'Inspiring Steps' }, mood: 'inspiratif', bpm: 100, durationSec: 8, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, baseMidi: 62, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] },
  { id: 'santai-senja', title: { id: 'Senja Santai', en: 'Warm Lo-Fi' }, mood: 'santai', bpm: 84, durationSec: 8, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, baseMidi: 57, chords: [[0, 3, 7, 10], [5, 8, 12, 15], [3, 7, 10, 14], [7, 10, 14]] },
  { id: 'anak-riang', title: { id: 'Bermain Riang', en: 'Playful Kids' }, mood: 'anak', bpm: 120, durationSec: 8, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, baseMidi: 64, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] },
  { id: 'dramatis-ombak', title: { id: 'Ombak Dramatis', en: 'Dramatic Swell' }, mood: 'dramatis', bpm: 90, durationSec: 8, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, baseMidi: 52, chords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 11, 14]] },
  { id: 'epik-nusantara', title: { id: 'Pelayaran Epik', en: 'Epic Voyage' }, mood: 'epik', bpm: 96, durationSec: 8, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, baseMidi: 55, chords: [[0, 7, 12], [-2, 5, 10], [-4, 3, 7], [0, 7, 12]] },
  { id: 'korporat-fokus', title: { id: 'Fokus Modern', en: 'Modern Corporate' }, mood: 'korporat', bpm: 108, durationSec: 8, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, baseMidi: 60, chords: [[0, 4, 9], [5, 9, 12], [7, 11, 14], [2, 5, 9]] },
  { id: 'energik-gerak', title: { id: 'Ritme Energik', en: 'Upbeat Pulse' }, mood: 'energik', bpm: 124, durationSec: 8, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, baseMidi: 59, chords: [[0, 4, 7], [4, 7, 11], [5, 9, 12], [7, 11, 14]] },
  { id: 'misteri-malam', title: { id: 'Kisah Malam', en: 'Night Mystery' }, mood: 'misteri', bpm: 78, durationSec: 8, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, baseMidi: 53, chords: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 2, 7]] },
  { id: 'retro-neon', title: { id: 'Arcade Senja', en: 'Retro Synth' }, mood: 'retro', bpm: 116, durationSec: 8, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, baseMidi: 58, chords: [[0, 7, 12], [3, 10, 15], [5, 12, 17], [7, 14, 19]] },
];

/** 30 efek suara CC0 terkurasi (whoosh, pop, chime, click, impact, riser) untuk Stage ANIMATE & Timeline picker. */
export const SFX_LIBRARY: readonly BuiltinSfxItem[] = [
  { id: 'whoosh-soft', title: { id: 'Desir Halus', en: 'Soft Whoosh' }, category: 'whoosh', durationSec: 0.45, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 220, freqEnd: 880, waveform: 'noise' },
  { id: 'whoosh-fast', title: { id: 'Desir Cepat', en: 'Fast Whoosh' }, category: 'whoosh', durationSec: 0.3, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 300, freqEnd: 1400, waveform: 'noise' },
  { id: 'whoosh-deep', title: { id: 'Desir Dalam', en: 'Deep Whoosh' }, category: 'whoosh', durationSec: 0.6, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 120, freqEnd: 460, waveform: 'noise' },
  { id: 'whoosh-air', title: { id: 'Angin Lewat', en: 'Air Sweep' }, category: 'whoosh', durationSec: 0.5, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 400, freqEnd: 1100, waveform: 'noise' },
  { id: 'whoosh-swipe', title: { id: 'Geser Layar', en: 'Page Swipe' }, category: 'whoosh', durationSec: 0.35, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 280, freqEnd: 920, waveform: 'noise' },
  { id: 'pop-bubble', title: { id: 'Gelembung Pop', en: 'Bubble Pop' }, category: 'pop', durationSec: 0.14, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 320, freqEnd: 780, waveform: 'sine' },
  { id: 'pop-ui', title: { id: 'Pop UI', en: 'UI Pop' }, category: 'pop', durationSec: 0.12, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 440, freqEnd: 900, waveform: 'sine' },
  { id: 'pop-soft', title: { id: 'Pop Lembut', en: 'Soft Pop' }, category: 'pop', durationSec: 0.16, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 260, freqEnd: 540, waveform: 'triangle' },
  { id: 'pop-crisp', title: { id: 'Pop Renyah', en: 'Crisp Pop' }, category: 'pop', durationSec: 0.1, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 520, freqEnd: 1120, waveform: 'sine' },
  { id: 'pop-double', title: { id: 'Pop Ganda', en: 'Double Pop' }, category: 'pop', durationSec: 0.22, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 380, freqEnd: 820, waveform: 'sine' },
  { id: 'chime-sparkle', title: { id: 'Kilau Lonceng', en: 'Sparkle Chime' }, category: 'chime', durationSec: 0.65, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 880, freqEnd: 1320, waveform: 'sine' },
  { id: 'chime-success', title: { id: 'Lonceng Sukses', en: 'Success Chime' }, category: 'chime', durationSec: 0.55, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 660, freqEnd: 990, waveform: 'sine' },
  { id: 'chime-bell', title: { id: 'Lonceng Lembut', en: 'Soft Bell' }, category: 'chime', durationSec: 0.7, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 523, freqEnd: 523, waveform: 'sine' },
  { id: 'chime-bright', title: { id: 'Dentingan Cerah', en: 'Bright Ding' }, category: 'chime', durationSec: 0.45, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 1046, freqEnd: 1046, waveform: 'triangle' },
  { id: 'chime-hint', title: { id: 'Isyarat Halus', en: 'Gentle Hint' }, category: 'chime', durationSec: 0.4, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 784, freqEnd: 1175, waveform: 'sine' },
  { id: 'click-subtle', title: { id: 'Klik Halus', en: 'Subtle Click' }, category: 'click', durationSec: 0.06, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 1100, freqEnd: 400, waveform: 'triangle' },
  { id: 'click-key', title: { id: 'Ketuk Tombol', en: 'Key Tap' }, category: 'click', durationSec: 0.07, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 900, freqEnd: 350, waveform: 'sine' },
  { id: 'click-tick', title: { id: 'Detak Jam', en: 'Clock Tick' }, category: 'click', durationSec: 0.05, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 1400, freqEnd: 600, waveform: 'triangle' },
  { id: 'click-snap', title: { id: 'Klik Tegas', en: 'Crisp Snap' }, category: 'click', durationSec: 0.08, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 1200, freqEnd: 500, waveform: 'sine' },
  { id: 'click-switch', title: { id: 'Sakelar UI', en: 'Toggle Switch' }, category: 'click', durationSec: 0.09, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 700, freqEnd: 1100, waveform: 'triangle' },
  { id: 'impact-warm', title: { id: 'Benturan Hangat', en: 'Warm Thud' }, category: 'impact', durationSec: 0.35, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 160, freqEnd: 48, waveform: 'sine' },
  { id: 'impact-deep', title: { id: 'Dentuman Dalam', en: 'Deep Hit' }, category: 'impact', durationSec: 0.5, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 120, freqEnd: 38, waveform: 'sine' },
  { id: 'impact-drop', title: { id: 'Jatuh Ringan', en: 'Soft Drop' }, category: 'impact', durationSec: 0.25, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 220, freqEnd: 75, waveform: 'triangle' },
  { id: 'impact-punch', title: { id: 'Ketukan Tegas', en: 'Punch Hit' }, category: 'impact', durationSec: 0.28, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 190, freqEnd: 55, waveform: 'sine' },
  { id: 'impact-boom', title: { id: 'Gema Sinematik', en: 'Cinema Boom' }, category: 'impact', durationSec: 0.75, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 95, freqEnd: 34, waveform: 'sine' },
  { id: 'riser-swell', title: { id: 'Naik Halus', en: 'Gentle Riser' }, category: 'riser', durationSec: 0.9, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 220, freqEnd: 660, waveform: 'sine' },
  { id: 'riser-bright', title: { id: 'Naik Cerah', en: 'Bright Riser' }, category: 'riser', durationSec: 0.75, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 330, freqEnd: 990, waveform: 'triangle' },
  { id: 'riser-tension', title: { id: 'Ketegangan Naik', en: 'Tension Swell' }, category: 'riser', durationSec: 1.0, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 140, freqEnd: 420, waveform: 'noise' },
  { id: 'riser-lift', title: { id: 'Angkat Adegan', en: 'Scene Lift' }, category: 'riser', durationSec: 0.65, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 260, freqEnd: 780, waveform: 'sine' },
  { id: 'riser-spark', title: { id: 'Kilas Naik', en: 'Quick Lift' }, category: 'riser', durationSec: 0.4, license: 'CC0-1.0', attribution: CC0_ATTRIBUTION, freqStart: 400, freqEnd: 1200, waveform: 'triangle' },
];

const midiToFreq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Menghasilkan buffer WAV deterministik 24 kHz mono untuk trek musik bawaan CC0 (bebas hak cipta & siap diputar/loop). */
export function synthesizeMusicTrackWav(trackId: string): Buffer | undefined {
  const track = MUSIC_LIBRARY.find((m) => m.id === trackId);
  if (!track) return undefined;
  const sampleRate = 24_000;
  const totalSamples = Math.round(track.durationSec * sampleRate);
  const pcm = Buffer.alloc(totalSamples * 2);
  const chordSamples = Math.floor(totalSamples / track.chords.length);
  const beatSamples = Math.floor((60 / track.bpm) * sampleRate);

  for (let i = 0; i < totalSamples; i++) {
    const chordIdx = Math.min(track.chords.length - 1, Math.floor(i / chordSamples));
    const chord = track.chords[chordIdx]!;
    const t = i / sampleRate;
    const localBeat = (i % beatSamples) / beatSamples;
    const env = Math.sin(Math.PI * Math.min(1, localBeat * 1.15)) * 0.45 + 0.55;
    // Fade halus di ujung loop supaya transisi ulang tidak berbunyi klik
    const edgeFade = Math.min(1, i / 600, (totalSamples - 1 - i) / 600);

    let sum = 0;
    for (const semi of chord) {
      const freq = midiToFreq(track.baseMidi + semi);
      sum += Math.sin(2 * Math.PI * freq * t);
    }
    // Tambah nada arpeggio lembut
    const arpNote = chord[(Math.floor(i / (beatSamples / 2))) % chord.length] ?? 0;
    const arpFreq = midiToFreq(track.baseMidi + arpNote + 12);
    const arpEnv = Math.exp(-((i % Math.max(1, Math.floor(beatSamples / 2))) / sampleRate) * 7);
    const val = ((sum / chord.length) * 0.35 * env + Math.sin(2 * Math.PI * arpFreq * t) * 0.2 * arpEnv) * edgeFade;
    const clamped = Math.max(-1, Math.min(1, val));
    pcm.writeInt16LE(Math.round(clamped * 22_000), i * 2);
  }
  return wrapPcmAsWav(pcm, sampleRate, 1, 16);
}

/** Menghasilkan buffer WAV deterministik 24 kHz mono untuk efek suara (SFX) bawaan CC0. */
export function synthesizeSfxWav(sfxId: string): Buffer | undefined {
  const sfx = SFX_LIBRARY.find((s) => s.id === sfxId);
  if (!sfx) return undefined;
  const sampleRate = 24_000;
  const totalSamples = Math.max(240, Math.round(sfx.durationSec * sampleRate));
  const pcm = Buffer.alloc(totalSamples * 2);

  let phase = 0;
  let lfsr = 0x5eed1234;
  for (let i = 0; i < totalSamples; i++) {
    const progress = i / totalSamples;
    const attack = Math.min(1, progress * 12);
    const decay = Math.pow(1 - progress, 1.8);
    const env = attack * decay;
    const freq = sfx.freqStart + (sfx.freqEnd - sfx.freqStart) * progress;
    phase += (2 * Math.PI * freq) / sampleRate;

    let sample = 0;
    if (sfx.waveform === 'sine') {
      sample = Math.sin(phase);
    } else if (sfx.waveform === 'triangle') {
      sample = (2 / Math.PI) * Math.asin(Math.sin(phase));
    } else {
      // Pseudo-random PRNG tersaring halus agar terdengar seperti whoosh udara lembut
      lfsr = (lfsr * 1664525 + 1013904223) >>> 0;
      const white = (lfsr / 0xffffffff) * 2 - 1;
      sample = white * 0.5 + Math.sin(phase) * 0.3;
    }

    const clamped = Math.max(-1, Math.min(1, sample * env * 0.75));
    pcm.writeInt16LE(Math.round(clamped * 24_000), i * 2);
  }
  return wrapPcmAsWav(pcm, sampleRate, 1, 16);
}

export function suggestMusicForMood(mood: string | undefined): BuiltinMusicTrack {
  if (!mood) return MUSIC_LIBRARY[0]!;
  const q = mood.toLowerCase();
  return MUSIC_LIBRARY.find((t) => q.includes(t.mood) || t.mood.includes(q)) ?? MUSIC_LIBRARY[0]!;
}
