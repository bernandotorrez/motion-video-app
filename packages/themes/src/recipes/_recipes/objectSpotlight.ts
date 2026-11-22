import { ambient, drift, glowElement, heroElement, textElement, themeBackground, enterAt, zone, type PropSource } from '../kit';
import type { RecipeDefinition } from '../types';

export interface ObjectSpotlightSlots {
  title: string;
  hero: PropSource;
  /** 1–3 keterangan pendek. */
  callouts: string[];
  backdrop?: PropSource;
}

/** Memperkenalkan satu benda: prop besar di tengah, keterangan di sekelilingnya. Kamera tilt halus. */
export const objectSpotlight: RecipeDefinition<ObjectSpotlightSlots> = {
  id: 'object-spotlight',
  title: 'Sorotan benda',
  cameraNote: 'orbit 2.5D / tilt halus',
  slots: [
    { name: 'title', kind: 'text', required: true, description: 'Nama benda (judul), tandai satu kata kunci' },
    { name: 'hero', kind: 'prop', required: true, description: 'Prop besar di tengah' },
    { name: 'callouts', kind: 'list', required: true, min: 1, max: 3, description: 'Keterangan singkat (≤ 5 kata)' },
    { name: 'backdrop', kind: 'prop', required: false, description: 'Latar belakang ilustratif' },
  ],
  build(s, ctx) {
    const wide = !ctx.portrait;
    const callouts = s.callouts.slice(0, 3);
    const spots = wide ? [[0.03, 0.3], [0.03, 0.55], [0.7, 0.42]] : [[0.05, 0.62], [0.52, 0.62], [0.28, 0.76]];
    return {
      elements: [
        glowElement(ctx, 'cahaya', zone(ctx, 0.2, 0.2, 0.6, 0.6)),
        ...(s.backdrop ? [heroElement(ctx, { id: 'latar', name: 'Latar', source: s.backdrop, zone: zone(ctx, 0, 0.1, 1, 0.8), from: 0, depth: 0.9, rimLight: false, preset: 'fade' })] : []),
        heroElement(ctx, { id: 'hero', name: 'Benda utama', source: s.hero, zone: zone(ctx, wide ? 0.3 : 0.12, wide ? 0.2 : 0.2, wide ? 0.4 : 0.76, wide ? 0.7 : 0.4), from: enterAt(ctx, 0, 4), depth: 0.3 }),
        textElement(ctx, { id: 'judul', name: 'Judul', text: s.title, zone: zone(ctx, 0.05, wide ? 0.03 : 0.04, 0.9, wide ? 0.16 : 0.14), size: 130, from: enterAt(ctx, 1, 8), role: 'headline', maxLines: 2 }),
        ...callouts.map((c, i) =>
          textElement(ctx, { id: `catatan${i + 1}`, name: `Keterangan ${i + 1}`, text: c, zone: zone(ctx, spots[i]![0]!, spots[i]![1]!, wide ? 0.27 : 0.43, 0.1), size: 56, from: enterAt(ctx, 2 + i, 12), role: 'body', depth: 0.1, maxLines: 2, preset: 'pop' }),
        ),
      ],
      ambient: [ambient('particles-dust', 0.45), ambient('god-rays', 0.4)],
      camera: drift(ctx, 'tilt', 0.04),
      background: themeBackground(),
    };
  },
};
