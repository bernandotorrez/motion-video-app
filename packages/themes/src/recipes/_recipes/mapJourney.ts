import { ambient, drift, glowElement, heroElement, textElement, themeBackground, enterAt, zone, type PropSource } from '../kit';
import type { RecipeDefinition } from '../types';

export interface MapJourneySlots {
  title: string;
  /** Peta (perkamen/flat). */
  map: PropSource;
  /** Titik jalur dalam pecahan area peta (0..1, kiri-atas = 0,0); minimal 2. */
  route: [number, number][];
  /** Kendaraan yang bergerak di jalur. */
  traveler: PropSource;
}

/** Perjalanan/jalur dagang: peta, rute yang tergambar, dan kendaraan mengikuti jalur. Kamera pan lambat. */
export const mapJourney: RecipeDefinition<MapJourneySlots> = {
  id: 'map-journey',
  title: 'Perjalanan di peta',
  cameraNote: 'pan mengikuti kendaraan',
  slots: [
    { name: 'title', kind: 'text', required: true, description: 'Judul perjalanan, tandai satu kata kunci' },
    { name: 'map', kind: 'prop', required: true, description: 'Peta latar' },
    { name: 'route', kind: 'list', required: true, min: 2, max: 8, description: 'Titik jalur (x,y 0..1 pada peta)' },
    { name: 'traveler', kind: 'prop', required: true, description: 'Kapal/kereta/kafilah yang bergerak' },
  ],
  build(s, ctx) {
    const wide = !ctx.portrait;
    const m = zone(ctx, 0.04, wide ? 0.22 : 0.2, 0.92, wide ? 0.72 : 0.62);
    // Titik rute dalam koordinat kanvas (pusat = 0,0): pecahan area peta → posisi di dalam zona peta.
    const base: [number, number][] = s.route.length >= 2 ? s.route : [[0.1, 0.8], [0.9, 0.2]];
    const route = base.map(([fx, fy]) => [Math.round(m.x + fx * m.w), Math.round(m.y + fy * m.h)] as [number, number]);
    const hero = heroElement(ctx, { id: 'peta', name: 'Peta', source: s.map, zone: m, from: 0, depth: 0.7, rimLight: false, preset: 'fade' });
    return {
      elements: [
        glowElement(ctx, 'cahaya', zone(ctx, 0.2, 0.3, 0.6, 0.4)),
        hero,
        {
          id: 'rute', type: 'route', name: 'Rute', from: enterAt(ctx, 1, 6), depth: 0.4, transform: { x: 0, y: 0 }, points: route, style: 'dashed', color: '$accent', strokeWidth: 8, traveler: 'kendaraan',
          keyframes: { drawProgress: [{ frame: enterAt(ctx, 1, 6), value: 0 }, { frame: Math.max(enterAt(ctx, 1, 6) + 20, Math.round(ctx.durationInFrames * 0.85)), value: 1 }] },
        },
        heroElement(ctx, { id: 'kendaraan', name: 'Kendaraan', source: s.traveler, zone: zone(ctx, 0.4, 0.4, 0.2, 0.1), from: enterAt(ctx, 2, 6), depth: 0.4, rimLight: false, preset: 'fade' }),
        textElement(ctx, { id: 'judul', name: 'Judul', text: s.title, zone: zone(ctx, 0.05, 0.03, 0.9, wide ? 0.17 : 0.15), size: 130, from: enterAt(ctx, 3, 8), role: 'headline', maxLines: 2 }),
      ],
      ambient: [ambient('water-shimmer', 0.4), ambient('clouds-drift', 0.4)],
      camera: drift(ctx, 'pan-x', 0.03),
      background: themeBackground(),
    };
  },
};
