import { ambient, drift, glowElement, heroElement, textElement, themeBackground, enterAt, zone, type PropSource } from '../kit';
import type { RecipeDefinition } from '../types';

export interface OutroCtaSlots {
  /** Ajakan (CTA), tandai satu kata kunci. */
  cta: string;
  hero: PropSource;
  logo?: PropSource;
}

/** Penutup: visual penutup, ajakan bertindak, dan logo. Kamera pull-out. */
export const outroCta: RecipeDefinition<OutroCtaSlots> = {
  id: 'outro-cta',
  title: 'Penutup & ajakan',
  cameraNote: 'pull-out',
  slots: [
    { name: 'cta', kind: 'text', required: true, description: 'Kalimat ajakan, tandai satu kata kunci' },
    { name: 'hero', kind: 'prop', required: true, description: 'Visual penutup' },
    { name: 'logo', kind: 'prop', required: false, description: 'Logo/merek' },
  ],
  build(s, ctx) {
    const wide = !ctx.portrait;
    return {
      elements: [
        glowElement(ctx, 'cahaya', zone(ctx, 0.15, 0.2, 0.7, 0.6)),
        heroElement(ctx, { id: 'hero', name: 'Visual penutup', source: s.hero, zone: wide ? zone(ctx, 0.5, 0.12, 0.45, 0.76) : zone(ctx, 0.12, 0.38, 0.76, 0.34), from: enterAt(ctx, 0, 2), depth: 0.35 }),
        textElement(ctx, { id: 'ajakan', name: 'Ajakan', text: s.cta, zone: wide ? zone(ctx, 0.04, 0.2, 0.42, 0.45) : zone(ctx, 0.05, 0.08, 0.9, 0.26), size: 140, from: enterAt(ctx, 1, 6), role: 'headline', maxLines: 3 }),
        ...(s.logo ? [heroElement(ctx, { id: 'logo', name: 'Logo', source: s.logo, zone: wide ? zone(ctx, 0.04, 0.72, 0.3, 0.16) : zone(ctx, 0.3, 0.78, 0.4, 0.14), from: enterAt(ctx, 2, 14), depth: 0.05, rimLight: false, preset: 'fade' })] : []),
      ],
      ambient: [ambient('particles-dust', 0.45), ambient('god-rays', 0.35)],
      camera: drift(ctx, 'pull-out', 0.06),
      background: themeBackground(),
    };
  },
};
