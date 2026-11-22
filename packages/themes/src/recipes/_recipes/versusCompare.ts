import { ambient, drift, glowElement, heroElement, textElement, themeBackground, enterAt, zone, type PropSource } from '../kit';
import type { RecipeDefinition } from '../types';

export interface VersusSide {
  label: string;
  hero: PropSource;
}
export interface VersusCompareSlots {
  title: string;
  left: VersusSide;
  right: VersusSide;
}

/** Perbandingan: dua sisi (kiri/kanan di lanskap, atas/bawah di potret) muncul bergantian dengan label. Kamera nyaris diam. */
export const versusCompare: RecipeDefinition<VersusCompareSlots> = {
  id: 'versus-compare',
  title: 'Perbandingan',
  cameraNote: 'nyaris statis + reveal bergantian',
  slots: [
    { name: 'title', kind: 'text', required: true, description: 'Judul perbandingan, tandai satu kata kunci' },
    { name: 'left', kind: 'prop', required: true, description: 'Sisi pertama: label + ilustrasi' },
    { name: 'right', kind: 'prop', required: true, description: 'Sisi kedua: label + ilustrasi' },
  ],
  build(s, ctx) {
    const wide = !ctx.portrait;
    const side = (i: 0 | 1, v: VersusSide) => {
      const heroZone = wide ? zone(ctx, i === 0 ? 0.04 : 0.52, 0.28, 0.44, 0.5) : zone(ctx, 0.15, i === 0 ? 0.2 : 0.55, 0.7, 0.2);
      const labelZone = wide ? zone(ctx, i === 0 ? 0.04 : 0.52, 0.8, 0.44, 0.12) : zone(ctx, 0.15, i === 0 ? 0.41 : 0.76, 0.7, 0.08);
      return [
        heroElement(ctx, { id: `sisi${i + 1}`, name: `Sisi ${i + 1}`, source: v.hero, zone: heroZone, from: enterAt(ctx, i * 2, 8), depth: i === 0 ? 0.3 : 0.5 }),
        textElement(ctx, { id: `label${i + 1}`, name: `Label ${i + 1}`, text: v.label, zone: labelZone, size: 64, from: enterAt(ctx, i * 2 + 1, 8), role: 'body', maxLines: 1, depth: 0.05 }),
      ];
    };
    return {
      elements: [
        glowElement(ctx, 'cahaya', zone(ctx, 0.2, 0.25, 0.6, 0.5)),
        textElement(ctx, { id: 'judul', name: 'Judul', text: s.title, zone: zone(ctx, 0.05, 0.03, 0.9, wide ? 0.2 : 0.13), size: 130, from: 0, role: 'headline', maxLines: 2 }),
        ...side(0, s.left),
        ...side(1, s.right),
      ],
      ambient: [ambient('particles-dust', 0.4), ambient('god-rays', 0.3)],
      camera: drift(ctx, 'micro'),
      background: themeBackground(),
    };
  },
};
