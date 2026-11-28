import { contrastRatio, createEmptyProject, lintSceneQuality, THEME_IDS, validateDocument } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import { ALL_THEMES, OKABE_ITO_DATA_PALETTE, getTheme, resolveThemeColorFor, themeLibraryIdsByKind } from './index';

/** Matriks simulasi deuteranopia (Machado et al. 2009 pendekatan standar) untuk uji palet aman buta warna. */
function simulateDeuteranopia(hex: string): [number, number, number] {
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return [
    0.367322 * r + 0.860646 * g - 0.227968 * b,
    0.280085 * r + 0.672501 * g + 0.047413 * b,
    -0.01182 * r + 0.04294 * g + 0.968881 * b,
  ];
}

function rgbDist(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

describe('M5 — 9 Tema Lengkap (T-110, T-111, T-157, T-112)', () => {
  it('seluruh 12 THEME_IDS terdaftar lengkap di registry dan lolos kontras WCAG ink >= 4.5:1', () => {
    expect(ALL_THEMES.map((t) => t.id).sort()).toEqual([...THEME_IDS].sort());
    for (const t of ALL_THEMES) {
      const p = t.tokens.palette;
      expect(contrastRatio(p['ink']!, p['bg']!), `${t.id} ink vs bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p['ink']!, p['surface']!), `${t.id} ink vs surface`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('T-110: isometric-3d & lowpoly-3d punya stage3d, model3d valid, minimal 3 contoh masing-masing', () => {
    const lib = themeLibraryIdsByKind();
    for (const id of ['isometric-3d', 'lowpoly-3d'] as const) {
      const t = getTheme(id)!;
      expect(t.requires3d).toBe(true);
      expect(t.fewShotScenes.length).toBeGreaterThanOrEqual(3);
      for (const s of t.fewShotScenes) expect(s.stage3d).toBeDefined();

      const doc = createEmptyProject({ id: `m5-${id}`, title: id, brief: '3d', aspect: '9:16', themeId: id });
      doc.storyboard = t.fewShotScenes.map((s, order) => ({
        id: s.storyboardId,
        order,
        title: s.name,
        narration: 'Adegan 3D',
        visualIntent: s.name,
        targetDurationSec: s.durationInFrames / 30,
        status: 'ready' as const,
      }));
      doc.scenes = [...t.fewShotScenes];
      const v = validateDocument(doc, { resolveColor: (c) => resolveThemeColorFor(id, c), libraryIds: lib });
      expect(v.ok, JSON.stringify(v)).toBe(true);
    }
  });

  it('T-111: infographic palet aman buta warna (simulasi deuteranopia terpisah jelas) & whiteboard draw-on + tangan', () => {
    // Cek semua pasangan warna data Okabe-Ito memiliki jarak perseptual jelas saat disimulasikan deuteranopia
    const sim = OKABE_ITO_DATA_PALETTE.map(simulateDeuteranopia);
    for (let i = 0; i < sim.length; i++) {
      for (let j = i + 1; j < sim.length; j++) {
        expect(rgbDist(sim[i]!, sim[j]!), `pair ${i}-${j}`).toBeGreaterThan(28);
      }
    }

    const wb = getTheme('whiteboard')!;
    expect(wb.fewShotScenes.length).toBeGreaterThanOrEqual(3);
    expect(wb.fewShotScenes.some((s) => s.elements.some((e) => e.enter?.preset === 'draw-on' && e.type === 'illustration' && 'libraryId' in e.source && e.source.libraryId === 'wb/marker-hand'))).toBe(true);

    const lib = themeLibraryIdsByKind();
    for (const id of ['infographic', 'corporate', 'whiteboard'] as const) {
      const t = getTheme(id)!;
      expect(t.fewShotScenes.length).toBeGreaterThanOrEqual(3);
      const doc = createEmptyProject({ id: `m5-${id}`, title: id, brief: 'biz', aspect: '9:16', themeId: id });
      doc.storyboard = t.fewShotScenes.map((s, order) => ({
        id: s.storyboardId,
        order,
        title: s.name,
        narration: 'Narasi',
        visualIntent: s.name,
        targetDurationSec: s.durationInFrames / 30,
        status: 'ready' as const,
      }));
      doc.scenes = [...t.fewShotScenes];
      const v = validateDocument(doc, { resolveColor: (c) => resolveThemeColorFor(id, c), libraryIds: lib });
      expect(v.ok, `${id}: ${JSON.stringify(v)}`).toBe(true);
    }
  });

  it('T-157: flat-2d & kinetic-type punya 6 golden scenes lolos Thumbnail Test (kinetic-type memakai quote-kinetic)', () => {
    const lib = themeLibraryIdsByKind();
    for (const id of ['flat-2d', 'kinetic-type'] as const) {
      const t = getTheme(id)!;
      expect(t.fewShotScenes).toHaveLength(6);
      const doc = createEmptyProject({ id: `m5-${id}`, title: id, brief: 'modern', aspect: '9:16', themeId: id });
      doc.storyboard = t.fewShotScenes.map((s, order) => ({
        id: s.storyboardId,
        order,
        title: s.name,
        narration: 'Adegan modern',
        visualIntent: s.name,
        targetDurationSec: s.durationInFrames / 30,
        status: 'ready' as const,
      }));
      doc.scenes = [...t.fewShotScenes];
      const v = validateDocument(doc, { resolveColor: (c) => resolveThemeColorFor(id, c), libraryIds: lib });
      expect(v.ok, `${id}: ${JSON.stringify(v)}`).toBe(true);
      expect(v.warnings, `${id} warnings`).toEqual([]);
      expect(lintSceneQuality(doc, { themeHasLook: true }), `${id} lint`).toEqual([]);
    }
    expect(getTheme('kinetic-type')!.fewShotScenes.every((s) => s.recipe === 'quote-kinetic')).toBe(true);
  });

  it('T-112: retro-neon (glitch lolos linter anti-kedip <= 3Hz) & paper-history valid penuh', () => {
    const lib = themeLibraryIdsByKind();
    for (const id of ['retro-neon', 'paper-history'] as const) {
      const t = getTheme(id)!;
      expect(t.fewShotScenes.length).toBeGreaterThanOrEqual(3);
      const doc = createEmptyProject({ id: `m5-${id}`, title: id, brief: 'art', aspect: '9:16', themeId: id });
      doc.storyboard = t.fewShotScenes.map((s, order) => ({
        id: s.storyboardId,
        order,
        title: s.name,
        narration: 'Narasi artistik',
        visualIntent: s.name,
        targetDurationSec: s.durationInFrames / 30,
        status: 'ready' as const,
      }));
      doc.scenes = [...t.fewShotScenes];
      const v = validateDocument(doc, { resolveColor: (c) => resolveThemeColorFor(id, c), libraryIds: lib });
      expect(v.ok, `${id}: ${JSON.stringify(v)}`).toBe(true);
      expect(v.warnings.filter((w) => w.rule === 'flash-rate'), `${id} flash-rate`).toEqual([]);
    }
  });
});
