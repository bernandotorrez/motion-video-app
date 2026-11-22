import { ambient, drift, enter, glowElement, heroElement, textElement, themeBackground, enterAt, zone, type PropSource } from '../kit';
import type { RecipeDefinition } from '../types';

export interface CharacterExplainSlots {
  /** Maskot atau benda yang akan diberi wajah. */
  character: PropSource;
  /** Kalimat gelembung bicara (≤ 12 kata), tandai satu kata kunci. */
  bubble: string;
  expression?: 'happy' | 'excited' | 'curious' | 'surprised' | 'wink' | 'worried' | 'cool';
  prop?: PropSource;
}

/** Explainer anak/sains: maskot berwajah (berkedip, bicara) dengan gelembung bicara dan satu prop. Kamera close-up ↔ medium. */
export const characterExplain: RecipeDefinition<CharacterExplainSlots> = {
  id: 'character-explain',
  title: 'Maskot menjelaskan',
  cameraNote: 'close-up ↔ medium',
  slots: [
    { name: 'character', kind: 'prop', required: true, description: 'Maskot/benda yang diberi wajah' },
    { name: 'bubble', kind: 'text', required: true, description: 'Kalimat gelembung bicara, tandai satu kata kunci' },
    { name: 'expression', kind: 'text', required: false, description: 'Ekspresi wajah (happy, excited, curious, …)' },
    { name: 'prop', kind: 'prop', required: false, description: 'Prop pendukung di samping maskot' },
  ],
  build(s, ctx) {
    const wide = !ctx.portrait;
    const heroZone = wide ? zone(ctx, 0.06, 0.12, 0.36, 0.78) : zone(ctx, 0.2, 0.4, 0.6, 0.5);
    return {
      elements: [
        glowElement(ctx, 'cahaya', zone(ctx, 0.1, 0.3, 0.8, 0.5)),
        heroElement(ctx, { id: 'maskot', name: 'Maskot', source: s.character, zone: heroZone, from: enterAt(ctx, 0, 2), depth: 0.3, partMotion: [] }),
        {
          id: 'wajah', type: 'face', name: 'Wajah', from: enterAt(ctx, 1, 6), depth: 0.3, attachTo: 'maskot', anchor: [0.5, 0.42], expression: s.expression ?? 'happy', talking: true,
          transform: { x: 0, y: 0, width: Math.round(Math.min(heroZone.w, heroZone.h) * 0.42) }, enter: enter(ctx, 'pop'),
        },
        ...(s.prop ? [heroElement(ctx, { id: 'prop', name: 'Prop', source: s.prop, zone: wide ? zone(ctx, 0.56, 0.5, 0.38, 0.4) : zone(ctx, 0.62, 0.62, 0.3, 0.2), from: enterAt(ctx, 2, 8), depth: 0.45, rimLight: false })] : []),
        textElement(ctx, { id: 'gelembung', name: 'Gelembung bicara', text: s.bubble, zone: wide ? zone(ctx, 0.48, 0.1, 0.48, 0.38) : zone(ctx, 0.05, 0.05, 0.9, 0.3), size: 110, from: enterAt(ctx, 3, 8), role: 'headline', maxLines: 4, depth: 0.05 }),
      ],
      ambient: [ambient('particles-dust', 0.4), ambient('bob', 0.4, { target: 'maskot' })],
      camera: drift(ctx, 'push-in', 0.08),
      background: themeBackground(),
    };
  },
};
