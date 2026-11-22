import type { SceneElementData } from '@gerak/scene-spec';
import { ambient, drift, glowElement, heroElement, textElement, themeBackground, enterAt, zone, type PropSource } from '../kit';
import type { RecipeDefinition } from '../types';

export interface DiagramLabel {
  text: string;
}
export interface CutawayDiagramSlots {
  title: string;
  /** Objek terpotong (lapisan bumi, gunung, mesin). */
  object: PropSource;
  /** 2–4 label lapisan, dari atas ke bawah. */
  labels: DiagramLabel[];
}

/** Sains/cara kerja: objek terpotong di satu sisi dan label lapisan berderet di sisi lain. Kamera tilt/dolly. */
export const cutawayDiagram: RecipeDefinition<CutawayDiagramSlots> = {
  id: 'cutaway-diagram',
  title: 'Diagram potongan',
  cameraNote: 'tilt / dolly',
  slots: [
    { name: 'title', kind: 'text', required: true, description: 'Judul diagram, tandai satu kata kunci' },
    { name: 'object', kind: 'prop', required: true, description: 'Objek terpotong' },
    { name: 'labels', kind: 'list', required: true, min: 2, max: 4, description: 'Label tiap lapisan (atas → bawah)' },
  ],
  build(s, ctx) {
    const wide = !ctx.portrait;
    const labels = s.labels.slice(0, 4);
    const n = Math.max(1, labels.length);
    const objZone = wide ? zone(ctx, 0.04, 0.24, 0.5, 0.7) : zone(ctx, 0.1, 0.18, 0.8, 0.4);
    const listZone = wide ? { fx: 0.58, fy: 0.28, fw: 0.38, fh: 0.62 } : { fx: 0.08, fy: 0.62, fw: 0.84, fh: 0.34 };
    const elements: SceneElementData[] = [
      glowElement(ctx, 'cahaya', zone(ctx, 0.1, 0.25, 0.8, 0.5)),
      textElement(ctx, { id: 'judul', name: 'Judul', text: s.title, zone: zone(ctx, 0.05, 0.03, 0.9, wide ? 0.2 : 0.13), size: 130, from: 0, role: 'headline', maxLines: 2 }),
      heroElement(ctx, { id: 'objek', name: 'Objek', source: s.object, zone: objZone, from: enterAt(ctx, 1, 2), depth: 0.35 }),
      ...labels.map((l, i) => {
        const h = listZone.fh / n;
        return textElement(ctx, { id: `lapisan${i + 1}`, name: `Label lapisan ${i + 1}`, text: l.text, zone: zone(ctx, listZone.fx, listZone.fy + i * h, listZone.fw, h * 0.8), size: 60, from: enterAt(ctx, 2 + i, 10), role: 'body', maxLines: 2, depth: 0.05 + i * 0.04, preset: 'slide' });
      }),
    ];
    return { elements, ambient: [ambient('particles-dust', 0.4), ambient('light-flicker', 0.2)], camera: drift(ctx, 'tilt', 0.04), background: themeBackground() };
  },
};
