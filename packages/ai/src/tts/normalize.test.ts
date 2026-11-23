import { describe, expect, it } from 'vitest';
import { normalizeTtsText, numberToEnglish, numberToIndonesian } from './normalize';

describe('normalizeTtsText (T-099)', () => {
  it('menghapus markup bold/highlight/italic/kode/heading tanpa mengubah kata', () => {
    expect(normalizeTtsText('**Langit** berwarna ==biru== dan *cerah*')).toBe('Langit berwarna biru dan cerah');
    expect(normalizeTtsText('# Judul Utama\nIni __penting__ dan `kode`')).toBe('Judul Utama Ini penting dan kode');
  });

  it('konversi bilangan Bahasa Indonesia dasar hingga triliun', () => {
    expect(numberToIndonesian(0)).toBe('nol');
    expect(numberToIndonesian(11)).toBe('sebelas');
    expect(numberToIndonesian(45)).toBe('empat puluh lima');
    expect(numberToIndonesian(100)).toBe('seratus');
    expect(numberToIndonesian(215)).toBe('dua ratus lima belas');
    expect(numberToIndonesian(1945)).toBe('seribu sembilan ratus empat puluh lima');
    expect(numberToIndonesian(25_000)).toBe('dua puluh lima ribu');
    expect(numberToIndonesian(1_250_000)).toBe('satu juta dua ratus lima puluh ribu');
    expect(numberToIndonesian(2_000_000_000)).toBe('dua miliar');
    expect(numberToIndonesian(1_000_000_000_000)).toBe('satu triliun');
  });

  it('mata uang Rupiah & Dolar (ID dan EN)', () => {
    expect(normalizeTtsText('Harganya Rp 25.000 saja', 'id')).toBe('Harganya dua puluh lima ribu rupiah saja');
    expect(normalizeTtsText('Modal awal Rp1.500.000', 'id')).toBe('Modal awal satu juta lima ratus ribu rupiah');
    expect(normalizeTtsText('Cost is $12.50', 'en')).toBe('Cost is twelve dollars fifty cents');
    expect(normalizeTtsText('Hanya $1 untuk mulai', 'id')).toBe('Hanya satu dolar untuk mulai');
    expect(normalizeTtsText('Rp 50.000,5', 'id')).toBe('lima puluh ribu koma lima rupiah');
  });

  it('tahun dan angka berimbuhan (ID dan EN)', () => {
    expect(normalizeTtsText('Merdeka pada tahun 1945', 'id')).toBe('Merdeka pada tahun seribu sembilan ratus empat puluh lima');
    expect(normalizeTtsText('Sejak 2026 kita mulai', 'id')).toBe('Sejak dua ribu dua puluh enam kita mulai');
    expect(normalizeTtsText('Peringkat ke-1 dan ke-3', 'id')).toBe('Peringkat kesatu dan ke tiga');
    expect(normalizeTtsText('Founded in 1945', 'en')).toBe('Founded in nineteen forty-five');
    expect(normalizeTtsText('Born in 2005 and 2026', 'en')).toBe('Born in two thousand five and twenty twenty-six');
    expect(normalizeTtsText('1st place and 2nd prize', 'en')).toBe('first place and second prize');
  });

  it('persentase, desimal, dan ribuan bertitik/berkoma', () => {
    expect(normalizeTtsText('Tumbuh 75%', 'id')).toBe('Tumbuh tujuh puluh lima persen');
    expect(normalizeTtsText('Naik 12,5% tiap bulan', 'id')).toBe('Naik dua belas koma lima persen tiap bulan');
    expect(normalizeTtsText('Sekitar 12.500 peserta', 'id')).toBe('Sekitar dua belas ribu lima ratus peserta');
    expect(normalizeTtsText('Pi is 3.14 and 50% off', 'en')).toBe('Pi is three point one four and fifty percent off');
    expect(normalizeTtsText('Over 12,500 students', 'en')).toBe('Over twelve thousand five hundred students');
  });

  it('singkatan umum Bahasa Indonesia dan Bahasa Inggris', () => {
    expect(normalizeTtsText('Oleh dr. Budi dkk.', 'id')).toBe('Oleh dokter Budi dan kawan-kawan');
    expect(normalizeTtsText('Bawa buku, pena, dll.', 'id')).toBe('Bawa buku, pena, dan lain-lain');
    expect(normalizeTtsText('Prof. Siti menulis No. 4', 'id')).toBe('profesor Siti menulis nomor empat');
    expect(normalizeTtsText('Use fruits, e.g. apples, etc.', 'en')).toBe('Use fruits, for example apples, and so on');
    expect(normalizeTtsText('Dr. Smith vs. Mr. Jones', 'en')).toBe('doctor Smith versus mister Jones');
  });

  it('kasus tepi: negatif, angka sangat panjang dibaca per digit, spasi dirapikan', () => {
    expect(numberToIndonesian(-5)).toBe('minus lima');
    expect(numberToEnglish(-12)).toBe('minus twelve');
    expect(normalizeTtsText('   Halo   **dunia**   123   ', 'id')).toBe('Halo dunia seratus dua puluh tiga');
    expect(normalizeTtsText('Kode 1234567890123', 'id')).toContain('satu dua tiga');
    expect(normalizeTtsText('', 'id')).toBe('');
  });
});
