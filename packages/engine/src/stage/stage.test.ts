import { describe, expect, it } from 'vitest';
import { createStageContext, cssFontFamily } from './context';

describe('cssFontFamily', () => {
  it('mengutip nama font bebas, termasuk yang diawali angka (Baloo 2)', () => {
    expect(cssFontFamily('Baloo 2')).toBe('"Baloo 2", sans-serif');
    expect(cssFontFamily('Plus Jakarta Sans')).toBe('"Plus Jakarta Sans", sans-serif');
  });

  it('daftar yang sudah dikutip/berkoma dibiarkan; karakter berbahaya dibuang', () => {
    expect(cssFontFamily('"Kalam", cursive')).toBe('"Kalam", cursive');
    expect(cssFontFamily("'Kalam'")).toBe("'Kalam'");
    expect(cssFontFamily('Evil"; color: red')).toBe('"Evil; color: red", sans-serif');
  });
});

describe('resolveFont', () => {
  const ctx = createStageContext({ width: 100, height: 100, fps: 30, seed: 1, theme: { colors: {}, fonts: { display: 'Baloo 2' } } });

  it('token tema dan nama langsung sama-sama menghasilkan keluarga font CSS yang valid', () => {
    expect(ctx.resolveFont('$display')).toBe('"Baloo 2", sans-serif');
    expect(ctx.resolveFont('Fredoka One')).toBe('"Fredoka One", sans-serif');
  });
});
