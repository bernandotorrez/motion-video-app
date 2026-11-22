import type { SceneElementData } from '@gerak/scene-spec';
import { ambient, drift, glowElement, heroElement, textElement, themeBackground, enterAt, zone, type PropSource } from '../kit';
import type { RecipeDefinition } from '../types';

export interface CardItem {
  title: string;
  hero: PropSource;
}
export interface ListCardsSlots {
  title: string;
  /** 2–4 kartu. */
  items: CardItem[];
}

/** Daftar poin: 2–4 kartu ilustrasi yang masuk bergantian (stagger). Kamera nyaris diam. */
export const listCards: RecipeDefinition<ListCardsSlots> = {
  id: 'list-cards',
  title: 'Kartu daftar',
  cameraNote: 'nyaris statis',
  slots: [
    { name: 'title', kind: 'text', required: true, description: 'Judul daftar, tandai satu kata kunci' },
    { name: 'items', kind: 'list', required: true, min: 2, max: 4, description: 'Kartu: judul + ilustrasi' },
  ],
  build(s, ctx) {
    const wide = !ctx.portrait;
    const items = s.items.slice(0, 4);
    const n = Math.max(1, items.length);
    const elements: SceneElementData[] = [
      glowElement(ctx, 'cahaya', zone(ctx, 0.1, 0.3, 0.8, 0.5)),
      textElement(ctx, { id: 'judul', name: 'Judul', text: s.title, zone: zone(ctx, 0.05, 0.03, 0.9, wide ? 0.2 : 0.13), size: 130, from: 0, role: 'headline', maxLines: 2 }),
    ];
    items.forEach((it, i) => {
      // Lanskap: satu deretan; potret: dua kolom (maks. 2 baris).
      const cols = wide ? n : Math.min(2, n);
      const col = wide ? i : i % 2;
      const row = wide ? 0 : Math.floor(i / 2);
      const cw = 0.92 / cols;
      const fx = 0.04 + col * cw;
      const fy = wide ? 0.3 : 0.2 + row * 0.38;
      const ch = wide ? 0.6 : 0.34;
      elements.push(
        {
          id: `kartu${i + 1}`, type: 'shape', shape: 'rect', name: `Kartu ${i + 1}`, from: enterAt(ctx, 1 + i, 2), depth: 0.55, radius: 36,
          transform: { x: Math.round(zone(ctx, fx + cw * 0.05, fy, cw * 0.9, ch).cx), y: Math.round(zone(ctx, fx, fy, cw, ch).cy), width: Math.round(zone(ctx, 0, 0, cw * 0.9, 1).w), height: Math.round(zone(ctx, 0, 0, 1, ch).h), opacity: 0.9 },
          fill: '$surface', enter: { preset: 'slide', duration: ctx.theme.motion.enterFrames, easing: ctx.theme.motion.easing, params: { direction: 'up', distance: 80 } },
        } as SceneElementData,
        heroElement(ctx, { id: `gambar${i + 1}`, name: `Gambar ${i + 1}`, source: it.hero, zone: zone(ctx, fx + cw * 0.12, fy + ch * 0.06, cw * 0.76, ch * 0.5), from: enterAt(ctx, 1 + i, 7), depth: 0.3, rimLight: false }),
        textElement(ctx, { id: `isi${i + 1}`, name: `Judul kartu ${i + 1}`, text: it.title, zone: zone(ctx, fx + cw * 0.1, fy + ch * 0.62, cw * 0.8, ch * 0.3), size: 56, from: enterAt(ctx, 1 + i, 13), role: 'body', maxLines: 3, depth: 0.05 }),
      );
    });
    return { elements, ambient: [ambient('particles-dust', 0.4), ambient('breathe', 0.4)], camera: drift(ctx, 'micro'), background: themeBackground() };
  },
};
