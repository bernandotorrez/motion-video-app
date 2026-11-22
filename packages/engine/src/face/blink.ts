import { hash01 } from '../time/noise';

/** Lama satu kedipan (detik) dan jeda antar kedipan (siklus rata-rata). */
export const BLINK_DURATION = 0.14;
export const BLINK_CYCLE = 3.4;
/** Peluang kedipan ganda (dua kedipan beruntun) pada suatu siklus. */
export const DOUBLE_BLINK_CHANCE = 0.18;
const DOUBLE_BLINK_GAP = 0.26;

/**
 * Kedipan ber-seed, bentuk tertutup: pada waktu `t` (detik), seberapa tertutup mata (0 = terbuka, 1 = tertutup).
 * Waktu dibagi ke siklus 3,4 dtk; tiap siklus punya waktu kedip acak (dari `seed` dan nomor siklus) sehingga dua
 * wajah dengan seed berbeda berkedip tidak serempak, dan seek mundur memberi hasil sama. Tanpa Math.random/Date.now.
 */
export function blinkAmount(t: number, seed: number): number {
  if (t < 0) return 0;
  const offset = hash01(seed, 0xb1) * BLINK_CYCLE; // fase awal berbeda per wajah
  const shifted = t + offset;
  const cycle = Math.floor(shifted / BLINK_CYCLE);
  const within = shifted - cycle * BLINK_CYCLE;
  const room = BLINK_CYCLE - BLINK_DURATION - DOUBLE_BLINK_GAP - 0.1;
  const start = 0.2 + hash01(seed, cycle, 1) * room;
  const pulse = (x: number) => (x >= 0 && x < BLINK_DURATION ? Math.sin((Math.PI * x) / BLINK_DURATION) : 0);
  const double = hash01(seed, cycle, 2) < DOUBLE_BLINK_CHANCE;
  return Math.max(pulse(within - start), double ? pulse(within - start - DOUBLE_BLINK_GAP) : 0);
}

/** Napas halus: skala 1 ± 1,2% dengan periode ±3,6 dtk, fase per wajah. */
export function breathScale(t: number, seed: number): number {
  const phase = hash01(seed, 0xb2);
  return 1 + 0.012 * Math.sin(2 * Math.PI * (t / 3.6 + phase));
}

/** Suku kata per detik saat bicara. */
const SYLLABLE_HZ = 5.5;

/**
 * Bukaan mulut (0..1) saat bicara. Bila ada `level` (amplitudo VO, 0..1) mulut mengikutinya (dihaluskan jadi kisaran
 * 0..1); kalau tidak, pola suku kata semu ber-seed ±5,5 Hz dengan tinggi acak per suku kata dan jeda napas per kalimat.
 */
export function talkOpenness(t: number, seed: number, level?: number): number {
  if (level !== undefined) return Math.min(1, Math.max(0, level));
  if (t < 0) return 0;
  const syllable = Math.floor(t * SYLLABLE_HZ);
  const within = t * SYLLABLE_HZ - syllable;
  // jeda napas: ±1 dari 9 suku kata diam
  if (hash01(seed, 0x7a, Math.floor(syllable / 9)) < 0.11 && syllable % 9 > 6) return 0;
  const height = 0.35 + 0.65 * hash01(seed, 0x7b, syllable);
  return height * Math.sin(Math.PI * within);
}
