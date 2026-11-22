import { describe, expect, it } from 'vitest';
import { createEmptyProject, GOLD_METAL_EFFECTIVE, lintDocument, treatmentForeground, type ProjectDocumentData } from './index';

const base = (): ProjectDocumentData => createEmptyProject({ title: 't', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1, now: new Date('2026-01-01T00:00:00Z') });

const docWithText = (color: string, treatment: string | undefined, bg: string): ProjectDocumentData => {
  const d = base();
  d.scenes.push({
    id: 's1', storyboardId: 'sb1', name: 's', recipe: 'quote-kinetic', durationInFrames: 90, durationLocked: false, ambient: [],
    background: { kind: 'solid', color: bg },
    elements: [{ id: 'judul', type: 'text', name: 'Judul', from: 0, text: 'Kerajaan', transform: { x: 0, y: 0, width: 600 }, style: { font: 'x', size: 100, weight: 700, color, align: 'center' }, ...(treatment ? { treatment } : {}) }],
  } as never);
  return d;
};
const contrastWarnings = (d: ProjectDocumentData) => lintDocument(d).filter((i) => i.rule === 'text-contrast');

describe('treatmentForeground', () => {
  it('label-tag dan chunky-sticker dilewati; gold-metal memakai warna efektif; lainnya style.color', () => {
    expect(treatmentForeground('label-tag', '#000000')).toEqual({ skip: true });
    expect(treatmentForeground('chunky-sticker', '#000000')).toEqual({ skip: true });
    expect(treatmentForeground('gold-metal', '#000000')).toEqual({ skip: false, color: GOLD_METAL_EFFECTIVE, replaced: true });
    expect(treatmentForeground('neon-tube', '#FF00FF')).toEqual({ skip: false, color: '#FF00FF', replaced: false });
    expect(treatmentForeground(undefined, '#123456')).toEqual({ skip: false, color: '#123456', replaced: false });
  });
});

describe('linter kontras dengan treatment (AC T-145: kontras tetap dicek)', () => {
  it('tanpa treatment: teks gelap di latar gelap = peringatan; terang = aman', () => {
    expect(contrastWarnings(docWithText('#223344', undefined, '#0C2A33'))).toHaveLength(1);
    expect(contrastWarnings(docWithText('#FFFFFF', undefined, '#0C2A33'))).toHaveLength(0);
  });

  it('gold-metal diperiksa dengan warna emas efektif, bukan style.color: emas di latar gelap aman walau style.color gelap', () => {
    expect(contrastWarnings(docWithText('#112233', 'gold-metal', '#0B1433'))).toHaveLength(0);
  });

  it('gold-metal di latar terang = peringatan, dan sarannya mengganti treatment (tanpa auto-fix warna yang tak berguna)', () => {
    const w = contrastWarnings(docWithText('#112233', 'gold-metal', '#F2E6C8'));
    expect(w).toHaveLength(1);
    expect(w[0]!.message).toContain('ganti treatment');
    expect(w[0]!.fix).toBeUndefined();
  });

  it('label-tag dan chunky-sticker tidak diperingatkan kontras terhadap latar adegan', () => {
    expect(contrastWarnings(docWithText('#0C2A33', 'label-tag', '#0C2A33'))).toHaveLength(0);
    expect(contrastWarnings(docWithText('#0C2A33', 'chunky-sticker', '#0C2A33'))).toHaveLength(0);
  });

  it('neon-tube, clean-bold, ink-serif, poster-shadow, handwritten tetap memakai style.color', () => {
    for (const t of ['neon-tube', 'clean-bold', 'ink-serif', 'poster-shadow', 'handwritten']) expect(contrastWarnings(docWithText('#223344', t, '#0C2A33')), t).toHaveLength(1);
  });
});
