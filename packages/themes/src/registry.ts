import { RECIPES } from './recipes/index';
import type { RecipeTheme } from './recipes/kit';
import type { RecipeId } from './recipes/types';
import { ALPHA_LUTS } from './_luts/cubeGen';
import { cinematicStoryTheme } from './cinematic-story/theme';
import { corporateTheme, infographicTheme, whiteboardTheme } from './extended/packsBusiness';
import { isometric3dTheme, lowpoly3dTheme } from './extended/packs3d';
import { flat2dTheme, kineticTypeTheme } from './extended/packsModern';
import { paperHistoryTheme, retroNeonTheme } from './extended/packsArtistic';
import { kawaiiExplainerTheme } from './kawaii-explainer/theme';
import { kidsCartoonTheme } from './kids-cartoon/theme';
import type { LibItem, ThemeDefinition } from './types';

export const ALPHA_THEMES: readonly ThemeDefinition[] = [
  cinematicStoryTheme,
  kawaiiExplainerTheme,
  kidsCartoonTheme,
];

export const ALL_THEMES: readonly ThemeDefinition[] = [
  flat2dTheme,
  kineticTypeTheme,
  kidsCartoonTheme,
  isometric3dTheme,
  lowpoly3dTheme,
  infographicTheme,
  corporateTheme,
  whiteboardTheme,
  retroNeonTheme,
  paperHistoryTheme,
  cinematicStoryTheme,
  kawaiiExplainerTheme,
];

const BY_ID: ReadonlyMap<string, ThemeDefinition> = new Map(ALL_THEMES.map((t) => [t.id, t]));

/** Palet ringkas cadangan untuk 9 tema M6 agar tidak pernah jatuh ke warna magenta #FF00FF bila dipilih di pratinjau. */
const FALLBACK_PALETTES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'flat-2d': { bg: '#0E1F2F', bg2: '#1B344D', surface: '#162A3E', ink: '#F7F4EC', primary: '#FF6B5B', accent: '#FFD166', accent2: '#4ECDC4', outline: '#091521' },
  'kinetic-type': { bg: '#0E0E12', bg2: '#1C1C24', surface: '#17171E', ink: '#FAFAFA', primary: '#00F5D4', accent: '#FFBE0B', accent2: '#8338EC', outline: '#050507' },
  'isometric-3d': { bg: '#EFF5FA', bg2: '#DCE9F5', surface: '#FFFFFF', ink: '#1E2A3A', primary: '#3B6FD8', accent: '#FF8A4C', accent2: '#3AB795', outline: '#1E2A3A' },
  'lowpoly-3d': { bg: '#1D1836', bg2: '#3B2854', surface: '#2B2145', ink: '#FFF3E6', primary: '#FF7B54', accent: '#FFB26B', accent2: '#5BC0BE', outline: '#120E24' },
  infographic: { bg: '#F7F9FC', bg2: '#E6ECF5', surface: '#FFFFFF', ink: '#1B2538', primary: '#0072B2', accent: '#E69F00', accent2: '#009E73', outline: '#1B2538' },
  corporate: { bg: '#F4F6FA', bg2: '#E3E8F2', surface: '#FFFFFF', ink: '#1A2438', primary: '#1F539A', accent: '#E57A25', accent2: '#2B8C7E', outline: '#1A2438' },
  whiteboard: { bg: '#FCFBF7', bg2: '#F0EDE2', surface: '#FFFFFF', ink: '#1F242B', primary: '#D1493B', accent: '#F2A922', accent2: '#2E7D6B', outline: '#1F242B' },
  'retro-neon': { bg: '#170B2B', bg2: '#2C124D', surface: '#220E3B', ink: '#FFF5FC', primary: '#FF4DCA', accent: '#36F9F6', accent2: '#FFE66D', outline: '#0B0416' },
  'paper-history': { bg: '#F4EAD5', bg2: '#E4D3B0', surface: '#FBF5E8', ink: '#2F2217', primary: '#9E3223', accent: '#B8872B', accent2: '#4A6B5C', outline: '#2F2217' },
};

const SVG_BY_ID: ReadonlyMap<string, string> = (() => {
  const m = new Map<string, string>();
  for (const t of ALL_THEMES) {
    for (const item of [...t.library.props, ...t.library.kits, ...t.library.ornaments, ...t.library.svg, ...t.library.characters]) {
      if (item.svg) m.set(item.id, item.svg);
    }
  }
  return m;
})();

const LUT_BY_ID: ReadonlyMap<string, string> = (() => {
  const m = new Map<string, string>();
  for (const [id, data] of Object.entries(ALPHA_LUTS)) m.set(id, data.cube);
  for (const t of ALL_THEMES) {
    for (const l of t.library.luts) if (l.cube) m.set(l.id, l.cube);
  }
  return m;
})();

export function listThemes(): readonly ThemeDefinition[] {
  return ALL_THEMES;
}

export function getTheme(id: string): ThemeDefinition | undefined {
  return BY_ID.get(id);
}

/** Mengembalikan palet lengkap tema (tema Alpha penuh, atau palet cadangan untuk 9 tema non-Alpha). */
export function paletteForTheme(themeId: string): Readonly<Record<string, string>> {
  return BY_ID.get(themeId)?.tokens.palette ?? FALLBACK_PALETTES[themeId] ?? cinematicStoryTheme.tokens.palette;
}

/** Meresolusi `$token` warna untuk tema tertentu menjadi hex. */
export function resolveThemeColorFor(themeId: string, color: string): string | undefined {
  if (!color.startsWith('$')) return color;
  return paletteForTheme(themeId)[color.slice(1)];
}

/** Konversi tema menjadi masukan `Composition` / `createStageContext`. */
export function toRenderTheme(themeId: string): {
  colors: Readonly<Record<string, string>>;
  fonts: Readonly<Record<string, string>>;
  look?: ThemeDefinition['look'];
} {
  const t = BY_ID.get(themeId);
  if (t) {
    return {
      colors: t.tokens.palette,
      fonts: { display: t.tokens.fonts.display, body: t.tokens.fonts.body },
      look: t.look,
    };
  }
  return {
    colors: paletteForTheme(themeId),
    fonts: { display: '"Baloo 2", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
  };
}

/** Konversi tema ke bentuk `RecipeTheme` untuk `buildRecipeScene`. */
export function toRecipeTheme(themeId: string): RecipeTheme {
  const t = BY_ID.get(themeId);
  if (!t) {
    return {
      colors: paletteForTheme(themeId),
      motion: { stagger: 5, enterFrames: 20, easing: 'easeOutCubic' },
      treatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'gold-metal' },
    };
  }
  return {
    colors: t.tokens.palette,
    motion: { stagger: t.motion.stagger, enterFrames: t.motion.enterFrames, easing: t.motion.easings[0] ?? 'easeOutCubic' },
    treatments: t.textTreatments,
    look: t.look,
  };
}

/** Mengambil SVG siap-sanitasi untuk `libraryId` pustaka tema. */
export function resolveThemeSvg(libraryId: string): string | undefined {
  return SVG_BY_ID.get(libraryId);
}

/** Mengambil teks LUT `.cube` untuk `colorGrade.lut`. */
export function resolveThemeLut(name: string): string | undefined {
  return LUT_BY_ID.get(name);
}

/** Daftar datar semua aset di seluruh tema terdaftar. */
export function allThemeLibraryItems(): readonly LibItem[] {
  const out: LibItem[] = [];
  for (const t of ALL_THEMES) {
    out.push(...t.library.props, ...t.library.kits, ...t.library.ornaments, ...t.library.svg, ...t.library.characters);
  }
  return out;
}

/** Peta ID pustaka tema berdasarkan jenis elemen untuk `ValidationContext.libraryIds`. */
export function themeLibraryIdsByKind(): Readonly<{
  illustration: ReadonlySet<string>;
  ornament: ReadonlySet<string>;
  lottie: ReadonlySet<string>;
  character: ReadonlySet<string>;
  sceneKit: ReadonlySet<string>;
}> {
  const illustration = new Set<string>();
  const ornament = new Set<string>();
  const lottie = new Set<string>();
  const character = new Set<string>();
  const sceneKit = new Set<string>();
  for (const t of ALL_THEMES) {
    for (const p of t.library.props) illustration.add(p.id);
    for (const s of t.library.svg) illustration.add(s.id);
    for (const k of t.library.kits) {
      illustration.add(k.id);
      sceneKit.add(k.id);
    }
    for (const o of t.library.ornaments) {
      illustration.add(o.id);
      ornament.add(o.id);
    }
    for (const l of t.library.lottie) lottie.add(l.id);
    for (const c of t.library.characters) {
      character.add(c.id);
      illustration.add(c.id);
    }
  }
  return { illustration, ornament, lottie, character, sceneKit };
}

/** Ringkasan katalog recipe terfilter untuk tema tertentu. */
export function themeRecipeSummaries(theme: ThemeDefinition): readonly { id: RecipeId; description: string }[] {
  return theme.recipes.map((id) => ({ id, description: RECIPES[id].title }));
}
