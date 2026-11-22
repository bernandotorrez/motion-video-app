import { ambient, drift, textElement, themeBackground, zone } from '../kit';
import type { RecipeDefinition } from '../types';

export interface QuoteKineticSlots {
  /** Kalimat yang muncul per kata; tandai satu kata kunci yang membesar. */
  quote: string;
  attribution?: string;
}

/** Kutipan/hook teks: kalimat muncul kata demi kata, kata kunci membesar. Recipe statis (tanpa ilustrasi/ambient wajib). */
export const quoteKinetic: RecipeDefinition<QuoteKineticSlots> = {
  id: 'quote-kinetic',
  title: 'Kutipan kinetik',
  cameraNote: 'shake mikro saat beat (drift sangat kecil)',
  slots: [
    { name: 'quote', kind: 'text', required: true, description: 'Kalimat, tandai satu kata kunci ==kata==' },
    { name: 'attribution', kind: 'text', required: false, description: 'Sumber kutipan' },
  ],
  build(s, ctx) {
    return {
      elements: [
        textElement(ctx, { id: 'kutipan', name: 'Kutipan', text: s.quote, zone: zone(ctx, 0.06, 0.2, 0.88, 0.5), size: 150, from: 0, role: 'headline', maxLines: 5, split: 'word', preset: 'word-by-word' }),
        ...(s.attribution ? [textElement(ctx, { id: 'sumber', name: 'Sumber', text: s.attribution, zone: zone(ctx, 0.2, 0.74, 0.6, 0.08), size: 52, from: 40, role: 'body', maxLines: 1, depth: 0 })] : []),
      ],
      ambient: [ambient('particles-dust', 0.3), ambient('light-flicker', 0.1)],
      camera: drift(ctx, 'micro'),
      background: themeBackground(),
    };
  },
};
