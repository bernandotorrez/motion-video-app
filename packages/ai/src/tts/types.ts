import type { TestResult } from '../providers/types';

export interface Voice {
  id: string;
  name: string;
  language: string;
  gender?: 'male' | 'female' | 'neutral';
  previewUrl?: string;
}

export interface WordTiming {
  word: string;
  startSec: number;
  endSec: number;
}

export interface SynthesizeRequest {
  text: string;
  voiceId: string;
  speed: number;
  language: string;
}

export interface SynthesizeResult {
  audio: Buffer;
  mime: 'audio/mpeg' | 'audio/wav';
  words?: WordTiming[];
  durationSec?: number;
}

export interface TtsProvider {
  readonly id: 'elevenlabs' | 'gemini';
  listVoices(lang?: string, signal?: AbortSignal): Promise<Voice[]>;
  synthesize(req: SynthesizeRequest, signal?: AbortSignal): Promise<SynthesizeResult>;
  testKey(signal?: AbortSignal): Promise<TestResult>;
}

/** Menghitung perkiraan jumlah suku kata (ID/EN) dari gugus vokal untuk pembagian waktu kata proporsional. */
export function syllableCount(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z\u00c0-\u024f]/gi, '');
  if (!clean) return 1;
  const groups = clean.match(/[aeiouy\u00c0-\u024f]+/gi);
  return Math.max(1, groups ? groups.length : 1);
}

/** Membagi total durasi audio ke kata-kata secara proporsional berdasarkan jumlah suku kata (+ bobot jeda tanda baca). */
export function proportionalWordTimings(text: string, durationSec: number): WordTiming[] {
  const tokens = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0 || durationSec <= 0) return [];
  const weights = tokens.map((t) => {
    const base = syllableCount(t);
    const pause = /[.!?]$/.test(t) ? 1.5 : /[,;:]$/.test(t) ? 0.75 : 0;
    return base + pause;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || tokens.length;
  let cursor = 0;
  return tokens.map((word, idx) => {
    const span = (weights[idx]! / totalWeight) * durationSec;
    const startSec = Math.round(cursor * 1000) / 1000;
    cursor += span;
    const endSec = Math.round(cursor * 1000) / 1000;
    return { word, startSec, endSec };
  });
}

/** Konversi timing detik menjadi frame bulat monotoon terhadap `fps`. */
export function wordsToFrames(
  words: readonly WordTiming[],
  fps: number,
): { text: string; startFrame: number; endFrame: number }[] {
  let prevEnd = 0;
  return words.map((w) => {
    const startFrame = Math.max(prevEnd, Math.round(w.startSec * fps));
    const endFrame = Math.max(startFrame + 1, Math.round(w.endSec * fps));
    prevEnd = endFrame;
    return { text: w.word, startFrame, endFrame };
  });
}
