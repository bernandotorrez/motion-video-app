import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast.ts';

// Nilai acuan: tabel referensi di skill antislop-human dan hasil contrast-check.py.
describe('contrastRatio', () => {
  it.each([
    ['#000000', '#FFFFFF', 21],
    ['#FFFFFF', '#333333', 12.63],
    ['#FFFFFF', '#666666', 5.74],
    ['#777777', '#FFFFFF', 4.48],
    ['#555555', '#000000', 2.82],
    ['#FFF1DE', '#0C2A33', 13.54],
  ])('%s di atas %s ≈ %s:1', (a, b, expected) => {
    expect(contrastRatio(a, b)).toBeCloseTo(expected, 1);
  });

  it('simetris', () => {
    expect(contrastRatio('#123456', '#ABCDEF')).toBe(contrastRatio('#ABCDEF', '#123456'));
  });

  it('menolak format warna yang tidak valid', () => {
    expect(() => contrastRatio('#fff', '#000')).toThrow();
  });

  it('#777777 di atas putih tidak lolos 4.5 walau dibulatkan terlihat mendekati', () => {
    expect(contrastRatio('#777777', '#FFFFFF')).toBeLessThan(4.5);
  });
});
