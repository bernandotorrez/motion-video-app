import { ambient, drift, enter, glowElement, heroElement, textElement, themeBackground, enterAt, zone, type PropSource } from '../kit';
import type { RecipeDefinition } from '../types';

export interface BigNumberSlots {
  value: number;
  unit?: string;
  context: string;
  hero: PropSource;
}

/** Fakta angka: angka besar yang menghitung naik, konteks, dan ilustrasi pendukung. Zoom kecil saat angka mendarat. */
export const bigNumber: RecipeDefinition<BigNumberSlots> = {
  id: 'big-number',
  title: 'Angka besar',
  cameraNote: 'zoom kecil saat angka mendarat',
  slots: [
    { name: 'value', kind: 'number', required: true, description: 'Angka (menghitung naik dari 0)' },
    { name: 'unit', kind: 'text', required: false, description: 'Satuan, mis. "orang", "km"' },
    { name: 'context', kind: 'text', required: true, description: 'Kalimat konteks, tandai satu kata kunci ==kata==' },
    { name: 'hero', kind: 'prop', required: true, description: 'Ilustrasi pendukung' },
  ],
  build(s, ctx) {
    const wide = !ctx.portrait;
    const num = zone(ctx, wide ? 0.05 : 0.05, wide ? 0.1 : 0.12, wide ? 0.5 : 0.9, wide ? 0.4 : 0.22);
    return {
      elements: [
        glowElement(ctx, 'cahaya', zone(ctx, 0.1, 0.1, 0.8, 0.5)),
        {
          id: 'angka', type: 'chart', name: 'Angka', from: enterAt(ctx, 0, 4), depth: 0, chartType: 'counter', data: [{ label: 'nilai', value: s.value }], ...(s.unit ? { unit: ` ${s.unit}` } : {}),
          transform: { x: Math.round(num.cx), y: Math.round(num.cy), width: Math.round(num.w), height: Math.round(num.h) },
          enter: enter(ctx, 'scale', { scaleFrom: 0.6 }), a11yLabel: `${s.value}${s.unit ? ` ${s.unit}` : ''}`,
        },
        heroElement(ctx, { id: 'hero', name: 'Ilustrasi', source: s.hero, zone: zone(ctx, wide ? 0.58 : 0.2, wide ? 0.15 : 0.4, wide ? 0.36 : 0.6, wide ? 0.7 : 0.3), from: enterAt(ctx, 1, 8), depth: 0.4 }),
        textElement(ctx, { id: 'konteks', name: 'Konteks', text: s.context, zone: zone(ctx, wide ? 0.05 : 0.05, wide ? 0.55 : 0.74, wide ? 0.5 : 0.9, wide ? 0.3 : 0.2), size: 100, from: enterAt(ctx, 2, 10), role: 'headline', maxLines: 3 }),
      ],
      ambient: [ambient('particles-dust', 0.45), ambient('light-flicker', 0.2)],
      camera: drift(ctx, 'push-in', 0.03),
      background: themeBackground(),
    };
  },
};
