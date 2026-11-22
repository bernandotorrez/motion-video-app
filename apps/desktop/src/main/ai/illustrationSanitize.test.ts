import { describe, expect, it } from 'vitest';
import { sanitizeSvgInMain } from '../assets/svgSanitizer';
import { ILLUSTRATE_GOOD, ILLUSTRATE_INPUT } from '../../../../../packages/ai/src/stages/__fixtures__/illustrateCase';
import { findParts } from '../../../../../packages/engine/src/illustration/markup';

describe('SVG hasil AI melewati sanitizer impor aset (jalur nyata) tanpa kehilangan struktur', () => {
  it('bagian part-*, pivot, gradien, dan variabel palet tetap utuh', async () => {
    const clean = await sanitizeSvgInMain(ILLUSTRATE_GOOD.svg);
    const parts = findParts(clean);
    for (const wanted of ILLUSTRATE_INPUT.parts) expect(parts.map((p) => p.id), wanted).toContain(wanted);
    // Pivot dari `data-pivot` terbaca engine persis seperti yang ditulis (bukan bawaan tengah).
    expect(parts.find((p) => p.id === 'part-hull')?.pivot).toEqual([0.5, 0.2]);
    expect(parts.find((p) => p.id === 'part-flag')?.pivot).toEqual([0, 0.5]);
    expect(clean).toContain('var(--p-primary)');
    expect(clean).toMatch(/linearGradient/i);
    expect(clean).toMatch(/viewBox="0 0 560 400"/);
  }, 30_000);

  it('markup berbahaya yang lolos validasi awal tetap dibuang sanitizer (lapis kedua)', async () => {
    const dirty = ILLUSTRATE_GOOD.svg.replace('<defs>', '<script>alert(1)</script><defs>').replace('<rect', '<rect onclick="alert(1)"');
    const clean = await sanitizeSvgInMain(dirty);
    expect(clean).not.toMatch(/<script|onclick/i);
  }, 30_000);
});
