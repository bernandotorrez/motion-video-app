import { wordsPerSecond as aiWps } from '@gerak/ai';
import { describe, expect, it } from 'vitest';
// Berkas ini ada di sisi main karena renderer dilarang mengimpor @gerak/ai (bahkan di tes); yang diuji adalah salinan di renderer.
import { checkNarration, countWords, wordsPerSecond } from '../../renderer/src/app/storyboard/narration';

describe('narasi', () => {
  it('kecepatan SAMA dengan paket ai untuk semua kombinasi bahasa/audiens', () => {
    for (const lang of ['id', 'en', 'en-US', 'id-ID']) for (const aud of ['umum', 'anak SD', 'kids', 'children', 'Profesional']) expect(wordsPerSecond(lang, aud)).toBe(aiWps(lang, aud));
  });
  it('menghitung kata: tanda baca/angka/spasi ganda', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('  Halo,   dunia! — 2026 ')).toBe(3);
    expect(countWords('...')).toBe(0);
  });
  it('perkiraan detik dan batas panjang (+15%)', () => {
    const text = Array(13).fill('kata').join(' ');
    expect(checkNarration(text, 5, 'id', 'umum')).toEqual({ words: 13, seconds: 5, tooLong: false });
    expect(checkNarration(`${text} kata kata`, 5, 'id', 'umum').tooLong).toBe(false); // 15 kata = batas (ceil(5×2,6×1,15))
    expect(checkNarration(`${text} kata kata kata`, 5, 'id', 'umum').tooLong).toBe(true);
    expect(checkNarration('', 5, 'id', 'umum')).toEqual({ words: 0, seconds: 0, tooLong: false });
  });
});
