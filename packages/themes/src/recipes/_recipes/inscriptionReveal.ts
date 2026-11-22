import { ambient, drift, glowElement, heroElement, textElement, enterAt, zone, type PropSource } from '../kit';
import type { RecipeDefinition } from '../types';

export interface InscriptionRevealSlots {
  /** Teks prasasti/kutipan; tandai satu kata kunci. */
  text: string;
  /** Segel/stempel/ornamen yang menyertai. */
  seal: PropSource;
  texture?: 'paper' | 'parchment' | 'chalkboard' | 'noise';
}

/** Kutipan, prasasti, dokumen: teks yang "tertulis" di atas tekstur dengan cahaya menyapu. Kamera push-in. */
export const inscriptionReveal: RecipeDefinition<InscriptionRevealSlots> = {
  id: 'inscription-reveal',
  title: 'Prasasti tertulis',
  cameraNote: 'push-in',
  slots: [
    { name: 'text', kind: 'text', required: true, description: 'Teks prasasti, tandai satu kata kunci' },
    { name: 'seal', kind: 'prop', required: true, description: 'Segel/cap/ornamen' },
    { name: 'texture', kind: 'text', required: false, description: 'paper | parchment | chalkboard | noise' },
  ],
  build(s, ctx) {
    const wide = !ctx.portrait;
    return {
      elements: [
        glowElement(ctx, 'cahaya', zone(ctx, 0.2, 0.25, 0.6, 0.5)),
        textElement(ctx, { id: 'teks', name: 'Teks prasasti', text: s.text, zone: zone(ctx, 0.07, wide ? 0.12 : 0.16, 0.86, wide ? 0.55 : 0.5), size: 120, from: enterAt(ctx, 0, 6), role: 'headline', maxLines: 5, depth: 0.1, preset: 'blur' }),
        heroElement(ctx, { id: 'segel', name: 'Segel', source: s.seal, zone: wide ? zone(ctx, 0.4, 0.72, 0.2, 0.22) : zone(ctx, 0.3, 0.72, 0.4, 0.2), from: enterAt(ctx, 2, 20), depth: 0.4, preset: 'pop' }),
      ],
      ambient: [ambient('particles-dust', 0.5), ambient('god-rays', 0.35)],
      camera: drift(ctx, 'push-in', 0.05),
      background: { kind: 'texture', texture: s.texture ?? 'parchment' },
      lighting: { preset: 'golden-hour', direction: 300 },
    };
  },
};
