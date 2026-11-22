/**
 * Kecepatan narasi (kata/detik) — HARUS sama dengan `wordsPerSecond` di `packages/ai/src/prompts/build.ts`
 * (renderer tidak boleh mengimpor paket ai; kesamaan dijaga `narration.test.ts`).
 */
export function wordsPerSecond(language: string, audience: string): number {
  const base = language.toLowerCase().startsWith('en') ? 2.45 : 2.6;
  return /kid|child|anak/i.test(audience) ? Math.round((base - 0.3) * 100) / 100 : base;
}

export const countWords = (text: string): number => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

export interface NarrationCheck {
  words: number;
  /** Perkiraan lama baca (detik, 1 desimal). */
  seconds: number;
  /** Narasi lebih dari 15% di atas yang muat dalam durasi adegan (aturan sama dengan `checkPlan`). */
  tooLong: boolean;
}

export function checkNarration(narration: string, durationSec: number, language: string, audience: string): NarrationCheck {
  const words = countWords(narration);
  const wps = wordsPerSecond(language, audience);
  return { words, seconds: Math.round((words / wps) * 10) / 10, tooLong: words > Math.ceil(durationSec * wps * 1.15) };
}
