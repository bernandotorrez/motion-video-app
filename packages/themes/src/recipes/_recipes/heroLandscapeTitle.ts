import { ambient, drift, glowElement, heroElement, textElement, themeBackground, enterAt, zone, type PropSource } from '../kit';
import type { RecipeDefinition } from '../types';

export interface HeroLandscapeTitleSlots {
  title: string;
  subtitle?: string;
  hero: PropSource;
  farLayer?: PropSource;
  ornament?: PropSource;
}

/** Pembuka/hook: judul besar di atas lanskap berlapis dengan prop utama di tengah. Kamera push-in lambat 5%. */
export const heroLandscapeTitle: RecipeDefinition<HeroLandscapeTitleSlots> = {
  id: 'hero-landscape-title',
  title: 'Judul di atas lanskap',
  cameraNote: 'push-in lambat 4–6%',
  slots: [
    { name: 'title', kind: 'text', required: true, description: 'Judul ≤ 7 kata, tandai satu kata kunci ==kata==' },
    { name: 'subtitle', kind: 'text', required: false, description: 'Subjudul pendek' },
    { name: 'hero', kind: 'prop', required: true, description: 'Prop/ilustrasi utama (pustaka atau permintaan)' },
    { name: 'farLayer', kind: 'prop', required: false, description: 'Lapisan latar jauh (gunung, cakrawala)' },
    { name: 'ornament', kind: 'prop', required: false, description: 'Ornamen hias (bingkai, mahkota)' },
  ],
  build(s, ctx) {
    const wide = !ctx.portrait;
    const elements = [
      glowElement(ctx, 'cahaya', zone(ctx, 0.2, 0.3, 0.6, 0.4)),
      ...(s.farLayer ? [heroElement(ctx, { id: 'jauh', name: 'Lapisan jauh', source: s.farLayer, zone: zone(ctx, 0, wide ? 0.35 : 0.42, 1, wide ? 0.55 : 0.3), from: enterAt(ctx, 0), depth: 0.8, rimLight: false, preset: 'fade' })] : []),
      heroElement(ctx, { id: 'hero', name: 'Prop utama', source: s.hero, zone: zone(ctx, wide ? 0.3 : 0.1, wide ? 0.38 : 0.45, wide ? 0.4 : 0.8, wide ? 0.55 : 0.4), from: enterAt(ctx, 1, 4), depth: 0.35 }),
      textElement(ctx, { id: 'judul', name: 'Judul', text: s.title, zone: zone(ctx, 0.05, wide ? 0.04 : 0.05, 0.9, wide ? 0.3 : 0.24), size: wide ? 130 : 150, from: enterAt(ctx, 2, 8), role: 'headline' }),
      ...(s.subtitle ? [textElement(ctx, { id: 'subjudul', name: 'Subjudul', text: s.subtitle, zone: zone(ctx, 0.1, wide ? 0.33 : 0.3, 0.8, 0.07), size: 52, from: enterAt(ctx, 3, 8), role: 'body', maxLines: 2 })] : []),
      ...(s.ornament ? [heroElement(ctx, { id: 'ornamen', name: 'Ornamen', source: s.ornament, zone: zone(ctx, 0.35, wide ? 0.88 : 0.9, 0.3, 0.08), from: enterAt(ctx, 4, 8), depth: 0.05, rimLight: false })] : []),
    ];
    return { elements, ambient: [ambient('particles-dust', 0.5), ambient('clouds-drift', 0.5)], camera: drift(ctx, 'push-in', 0.05), background: themeBackground() };
  },
};
