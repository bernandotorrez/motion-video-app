import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { contrastRatio, createEmptyProject, isUnsafeSvgMarkup, lintSceneQuality, validateDocument } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import {
  ALPHA_LUTS,
  ALPHA_THEMES,
  allThemeLibraryItems,
  getTheme,
  listThemes,
  paletteForTheme,
  resolveThemeColorFor,
  resolveThemeLut,
  resolveThemeSvg,
  themeLibraryIdsByKind,
  toRecipeTheme,
  toRenderTheme,
} from './index';

const ROOT = import.meta.dirname;

describe('T-154 Alpha Style Guides & Asset Library', () => {
  it('ada tepat 3 tema Alpha dengan 60 prop, 8 scene kit, ornamen, 3 maskot, dan 3 LUT .cube', () => {
    expect(ALPHA_THEMES).toHaveLength(3);
    expect(listThemes()).toHaveLength(12);
    const props = ALPHA_THEMES.flatMap((t) => t.library.props);
    const kits = ALPHA_THEMES.flatMap((t) => t.library.kits);
    const ornaments = ALPHA_THEMES.flatMap((t) => t.library.ornaments);
    const chars = ALPHA_THEMES.flatMap((t) => t.library.characters);
    const luts = ALPHA_THEMES.flatMap((t) => t.library.luts);

    expect(props).toHaveLength(60);
    expect(kits).toHaveLength(8);
    expect(ornaments.length).toBeGreaterThanOrEqual(9);
    expect(chars).toHaveLength(3);
    expect(luts).toHaveLength(3);
  });

  it('setiap aset punya metadata lengkap, lisensi tercatat, ID unik, dan SVG aman ber-part + data-pivot', () => {
    const items = allThemeLibraryItems();
    const ids = new Set<string>();
    for (const item of items) {
      expect(ids.has(item.id), `duplikat id ${item.id}`).toBe(false);
      ids.add(item.id);
      expect(item.license, item.id).toBeTruthy();
      expect(item.author, item.id).toBeTruthy();
      expect(item.tags.id.length, item.id).toBeGreaterThan(0);
      expect(item.tags.en.length, item.id).toBeGreaterThan(0);
      expect(item.description.length, item.id).toBeGreaterThan(8);
      if (item.svg) {
        expect(isUnsafeSvgMarkup(item.svg), item.id).toBe(false);
        expect(item.svg, item.id).toContain('viewBox="');
        expect(resolveThemeSvg(item.id)).toBe(item.svg);
        for (const p of item.parts ?? []) {
          expect(item.svg, `${item.id} hilang part ${p.id}`).toContain(`id="${p.id}"`);
          expect(item.svg, `${item.id} hilang data-pivot ${p.id}`).toContain('data-pivot="');
        }
      }
    }
  });

  it('3 maskot kids-cartoon memiliki semua pose (idle, wave, point, celebrate, think) dan part mulut/mata', () => {
    const kids = getTheme('kids-cartoon')!;
    expect(kids.library.characters.map((c) => c.id)).toEqual(['kids/mascot-bear', 'kids/mascot-cat', 'kids/mascot-owl']);
    for (const char of kids.library.characters) {
      for (const pose of ['idle', 'wave', 'point', 'celebrate', 'think']) {
        expect(char.poses).toContain(pose);
        expect(char.svg).toContain(`id="pose-${pose}"`);
      }
      expect(char.svg).toContain('id="part-eyes"');
      expect(char.svg).toContain('id="part-pupils"');
      expect(char.svg).toContain('id="part-mouth-closed"');
      expect(char.svg).toContain('id="part-mouth-open"');
    }
  });

  it('style-guide.md di disk sinkron dengan theme.styleGuide untuk ketiga tema Alpha', () => {
    for (const theme of ALPHA_THEMES) {
      const md = readFileSync(join(ROOT, theme.id, 'style-guide.md'), 'utf8');
      expect(md.trim()).toBe(theme.styleGuide.trim());
    }
  });

  it('3 berkas LUT .cube di disk cocok dengan ALPHA_LUTS dan memiliki 17³ = 4913 entri RGB sah', () => {
    for (const [name, lut] of Object.entries(ALPHA_LUTS)) {
      const disk = readFileSync(join(ROOT, '_luts', `${name}.cube`), 'utf8');
      expect(disk).toBe(lut.cube);
      expect(resolveThemeLut(name)).toBe(lut.cube);
      const rows = disk
        .split('\n')
        .map((l: string) => l.trim())
        .filter((l: string) => l && /^[0-9.]+\s+[0-9.]+\s+[0-9.]+$/.test(l));
      expect(rows).toHaveLength(17 ** 3);
    }
  });
});

describe('T-106 / T-107 / T-108 Theme Registry & Kontras WCAG', () => {
  it('ink kontras >= 4,5:1 terhadap bg dan surface di semua tema Alpha', () => {
    for (const t of ALPHA_THEMES) {
      const p = t.tokens.palette;
      expect(contrastRatio(p['ink']!, p['bg']!), `${t.id} ink vs bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p['ink']!, p['surface']!), `${t.id} ink vs surface`).toBeGreaterThanOrEqual(4.5);
      expect(resolveThemeColorFor(t.id, '$ink')).toBe(p['ink']);
    }
  });

  it('toRenderTheme & toRecipeTheme menghasilkan warna, font, look, dan fallback non-magenta untuk seluruh tema', () => {
    for (const id of ['cinematic-story', 'kawaii-explainer', 'kids-cartoon', 'flat-2d', 'retro-neon']) {
      const rt = toRenderTheme(id);
      expect(rt.colors['bg']).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(rt.colors['ink']).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(rt.fonts['display']).toBeTruthy();
      expect(rt.fonts['body']).toBeTruthy();
      expect(paletteForTheme(id)['accent']).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(toRecipeTheme(id).colors['bg']).toMatch(/^#/);
    }
  });
});

describe('T-155 Golden Scenes Alpha (Thumbnail Test & Library Refs)', () => {
  it('ketiga tema Alpha punya 6 golden scenes masing-masing, semua valid, 0 warning lintSceneQuality, dan semua libraryId tersedia', () => {
    const libraryIds = themeLibraryIdsByKind();
    for (const theme of ALPHA_THEMES) {
      expect(theme.fewShotScenes).toHaveLength(6);
      const doc = createEmptyProject({
        id: `golden-${theme.id}`,
        title: theme.name.id,
        brief: 'golden showcase',
        aspect: '9:16',
        themeId: theme.id,
        seed: 7,
        now: new Date('2026-11-22T00:00:00Z'),
      });
      doc.storyboard = theme.fewShotScenes.map((s, order) => ({
        id: s.storyboardId,
        order,
        title: s.name.slice(0, 40),
        narration: 'Contoh adegan emas tema.',
        visualIntent: s.name,
        targetDurationSec: s.durationInFrames / 30,
        status: 'ready' as const,
      }));
      doc.scenes = [...theme.fewShotScenes];

      const v = validateDocument(doc, {
        resolveColor: (c) => resolveThemeColorFor(theme.id, c),
        libraryIds,
      });
      expect(v.ok, `${theme.id} validate errors: ${'errors' in v ? JSON.stringify(v.errors) : ''}`).toBe(true);
      expect(v.warnings, `${theme.id} validate warnings`).toEqual([]);
      expect(lintSceneQuality(doc, { themeHasLook: true }), `${theme.id} quality warnings`).toEqual([]);

      for (const s of doc.scenes) {
        if (s.sceneKit) expect(resolveThemeSvg(s.sceneKit.kitId), s.sceneKit.kitId).toBeTruthy();
        for (const el of s.elements) {
          if (el.type === 'illustration' && 'libraryId' in el.source) expect(resolveThemeSvg(el.source.libraryId), el.source.libraryId).toBeTruthy();
          if (el.type === 'character') expect(resolveThemeSvg(el.libraryId), el.libraryId).toBeTruthy();
          if (el.type === 'ornament') expect(resolveThemeSvg(el.libraryId), el.libraryId).toBeTruthy();
        }
      }
    }
  });
});
