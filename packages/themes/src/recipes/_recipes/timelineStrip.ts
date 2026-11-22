import type { SceneElementData } from '@gerak/scene-spec';
import { ambient, drift, glowElement, heroElement, textElement, themeBackground, enterAt, zone, type PropSource } from '../kit';
import type { RecipeDefinition } from '../types';

export interface TimelinePoint {
  year: string;
  label: string;
  hero: PropSource;
}
export interface TimelineStripSlots {
  title: string;
  points: TimelinePoint[];
}

/** Sejarah/proses: 3–6 titik waktu berderet dengan ikon/ilustrasi, tahun, dan keterangan. Kamera pan horizontal lambat. */
export const timelineStrip: RecipeDefinition<TimelineStripSlots> = {
  id: 'timeline-strip',
  title: 'Garis waktu',
  cameraNote: 'pan horizontal lambat',
  slots: [
    { name: 'title', kind: 'text', required: true, description: 'Judul garis waktu, tandai satu kata kunci' },
    { name: 'points', kind: 'list', required: true, min: 3, max: 6, description: 'Titik waktu: tahun, label, ilustrasi' },
  ],
  build(s, ctx) {
    const wide = !ctx.portrait;
    const pts = s.points.slice(0, 6);
    const n = Math.max(1, pts.length);
    const elements: SceneElementData[] = [
      glowElement(ctx, 'cahaya', zone(ctx, 0.1, 0.3, 0.8, 0.4)),
      textElement(ctx, { id: 'judul', name: 'Judul', text: s.title, zone: zone(ctx, 0.05, 0.03, 0.9, wide ? 0.2 : 0.13), size: 130, from: 0, role: 'headline', maxLines: 2 }),
      {
        id: 'garis', type: 'shape', shape: 'line', name: 'Garis waktu', from: enterAt(ctx, 1), depth: 0.5,
        transform: { x: Math.round(zone(ctx, 0, 0, 1, 1).cx), y: Math.round(zone(ctx, 0, wide ? 0.58 : 0.6, 1, 0.02).cy), width: Math.round((ctx.safe.right - ctx.safe.left) * 0.92), height: 6 },
        stroke: '$accent', strokeWidth: 6, enter: { preset: 'draw-on', duration: 30, easing: 'easeOutCubic' },
      } as SceneElementData,
    ];
    pts.forEach((p, i) => {
      // Potret: baris 1–3 di atas garis, 4–6 di bawah (maks. 3 kolom); lanskap: satu deretan.
      const cols = wide ? n : Math.min(3, n);
      const col = wide ? i : i % 3;
      const row = wide ? 0 : Math.floor(i / 3);
      const cw = 0.92 / cols;
      const fx = 0.04 + col * cw;
      const fyHero = wide ? 0.25 : 0.2 + row * 0.38;
      elements.push(
        heroElement(ctx, { id: `titik${i + 1}`, name: `Titik ${i + 1}`, source: p.hero, zone: zone(ctx, fx + cw * 0.08, fyHero, cw * 0.84, wide ? 0.28 : 0.16), from: enterAt(ctx, 2 + i, 6), depth: i % 2 === 0 ? 0.3 : 0.5, rimLight: false }),
        textElement(ctx, { id: `tahun${i + 1}`, name: `Tahun ${i + 1}`, text: p.year, zone: zone(ctx, fx, fyHero + (wide ? 0.31 : 0.17), cw, 0.06), size: 56, from: enterAt(ctx, 2 + i, 8), role: 'body', maxLines: 1, depth: 0.05 }),
        textElement(ctx, { id: `ket${i + 1}`, name: `Keterangan ${i + 1}`, text: p.label, zone: zone(ctx, fx, fyHero + (wide ? 0.39 : 0.23), cw, 0.1), size: 44, from: enterAt(ctx, 2 + i, 10), role: 'body', maxLines: 2, depth: 0.05 }),
      );
    });
    return { elements, ambient: [ambient('particles-dust', 0.4), ambient('clouds-drift', 0.3)], camera: drift(ctx, 'pan-x', 0.03), background: themeBackground() };
  },
};
