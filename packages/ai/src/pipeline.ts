import type { ProjectDocumentData, ValidationContext } from '@gerak/scene-spec';
import {
  DEFAULT_RECIPE_THEME,
  getTheme,
  paletteForTheme,
  resolveThemeColorFor as themeResolveColor,
  themeLibraryIdsByKind,
  themeRecipeSummaries,
  type ThemeDefinition,
} from '@gerak/themes';
import type { LibraryItem } from './library/types';
import type { QualityMode } from './models';
import type { PromptCanvas, PromptTheme } from './prompts/types';
import { interimPromptTheme } from './prompts/interimTheme';
import type { PlanInput } from './stages/plan';
import type { RegenerateInput } from './stages/regenerate';
import type { SegmentInput } from './stages/segment';

export interface PipelineRequestOptions {
  /** Brief mentah (PLAN) — atau naskah pengguna (SEGMENT). */
  text: string;
  durationSec: number;
  audience?: string | undefined;
  language?: string | undefined;
  quality?: QualityMode | undefined;
  /** Model tahap perencanaan dari settings; kosong = default `models.ts`. */
  planModel?: string | undefined;
}

/** Kanvas prompt dari pengaturan proyek. */
export function canvasOfProject(project: ProjectDocumentData): PromptCanvas {
  const { width, height, fps, aspect } = project.settings;
  return { width, height, fps, aspect };
}

function toPromptTheme(theme: ThemeDefinition): PromptTheme {
  const libEntries = [
    ...theme.library.props,
    ...theme.library.kits,
    ...theme.library.ornaments,
    ...theme.library.svg,
    ...theme.library.characters,
  ].map((item) => ({ id: item.id, description: item.description }));

  return {
    id: theme.id,
    name: theme.name.en,
    directorNotes: theme.directorNotes,
    visualVocabulary: [...theme.visualVocabulary],
    palette: theme.tokens.palette,
    fonts: { display: theme.tokens.fonts.display, body: theme.tokens.fonts.body },
    motion: {
      description: theme.motion.description,
      easings: [...theme.motion.easings],
      enterFrames: theme.motion.enterFrames,
      exitFrames: theme.motion.exitFrames,
      stagger: theme.motion.stagger,
      transitions: [...theme.motion.transitions],
    },
    recipes: themeRecipeSummaries(theme),
    library: libEntries,
    do: [...theme.do],
    dont: [...theme.dont],
    fewShotScenes: theme.fewShotScenes.slice(0, 2).map((s) => JSON.stringify(s)),
  };
}

/** Tema prompt untuk proyek: memakai tema nyata dari `@gerak/themes`, jatuh ke `interimPromptTheme` untuk tema M6. */
export function promptThemeOf(project: ProjectDocumentData): PromptTheme {
  const real = getTheme(project.settings.themeId);
  if (real) return toPromptTheme(real);
  const fallback = interimPromptTheme(project.settings.themeId);
  return { ...fallback, palette: paletteForTheme(project.settings.themeId) };
}

/** Memetakan token warna tema (`$ink`) ke hex untuk lint kontras. */
export const resolveThemeColor = (token: string, themeId?: string): string | undefined =>
  themeId ? themeResolveColor(themeId, token) : (token.startsWith('$') ? DEFAULT_RECIPE_THEME.colors[token.slice(1)] : token);

/** Style guide Stage ILLUSTRATE untuk tema proyek (`INTERIM_STYLE_GUIDE` bila tema belum ada). */
export function styleGuideForTheme(themeId: string): string {
  return getTheme(themeId)?.styleGuide ?? INTERIM_STYLE_GUIDE;
}

/** Contoh SVG (maks. 2) dari prop tema untuk few-shot Stage ILLUSTRATE. */
export function exampleSvgsForTheme(themeId: string): readonly string[] {
  return (getTheme(themeId)?.library.props ?? []).slice(0, 2).map((p) => p.svg);
}

/** Mengonversi aset pustaka tema menjadi item indeks pencarian Stage ANIMATE/ILLUSTRATE (T-150). */
export function themeLibraryItemsFor(themeId: string): LibraryItem[] {
  const t = getTheme(themeId);
  if (!t) return [];
  const toKind = (k: string): LibraryItem['kind'] => (k === 'kit' ? 'kit' : k === 'ornament' ? 'ornament' : 'prop');
  return [
    ...t.library.props,
    ...t.library.kits,
    ...t.library.ornaments,
    ...t.library.svg,
    ...t.library.characters,
  ].map((item) => ({
    id: item.id,
    kind: toKind(item.kind),
    themeId: t.id,
    tags: { id: [...item.tags.id], en: [...item.tags.en] },
    description: item.poses ? `${item.description} (poses: ${item.poses.join(', ')})` : item.description,
    parts: (item.parts ?? []).map((p) => ({ id: p.id, motionHint: p.motionHint })),
  }));
}

/** ID pustaka sah per jenis elemen untuk validasi dokumen. */
export function themeValidationIds(): NonNullable<ValidationContext['libraryIds']> {
  return themeLibraryIdsByKind();
}

const common = (project: ProjectDocumentData, o: PipelineRequestOptions) => ({
  canvas: canvasOfProject(project),
  theme: promptThemeOf(project),
  audience: o.audience ?? project.meta.audience ?? 'umum',
  language: o.language ?? project.meta.language,
  ...(o.quality ? { mode: o.quality } : {}),
  ...(o.planModel ? { model: o.planModel } : {}),
});

/** Masukan Stage PLAN untuk sebuah proyek. Dipakai main DAN pembuat fixture agar hash rekaman identik. */
export function planInputFor(project: ProjectDocumentData, o: PipelineRequestOptions): PlanInput {
  return { ...common(project, o), brief: o.text, durationSec: o.durationSec };
}

/** Masukan Stage SEGMENT (naskah pengguna → storyboard). */
export function segmentInputFor(project: ProjectDocumentData, o: PipelineRequestOptions): SegmentInput {
  return { ...common(project, o), script: o.text };
}

/**
 * Panduan gaya gambar SEMENTARA untuk tema M6 yang belum punya `style-guide.md`:
 * aturan generik yang menjaga tampilan konsisten, tanpa karakter tema.
 */
export const INTERIM_STYLE_GUIDE =
  'Clean flat-vector look: consistent line weight, outline color var(--p-ink) at roughly 4% of the viewBox, three tones per object (base, a shadow 20% darker, a warm highlight), no gradients except one soft sky/sea gradient if the subject needs it.';

/** Masukan penulisan ulang satu adegan storyboard (dipakai main DAN pembuat fixture). `undefined` bila id tak ada. */
export function regenInputFor(
  project: ProjectDocumentData,
  storyboardId: string,
  o: { instruction?: string | undefined; quality?: QualityMode | undefined; model?: string | undefined } = {},
): RegenerateInput | undefined {
  const ordered = [...project.storyboard].sort((a, b) => a.order - b.order);
  const index = ordered.findIndex((s) => s.id === storyboardId);
  if (index < 0) return undefined;
  return {
    brief: project.meta.brief,
    canvas: canvasOfProject(project),
    audience: project.meta.audience ?? 'umum',
    language: project.meta.language,
    theme: promptThemeOf(project),
    scenes: ordered.map((s) => ({ title: s.title, narration: s.narration, onScreenText: s.onScreenText, visualIntent: s.visualIntent, layoutHint: s.layoutHint, targetDurationSec: s.targetDurationSec })),
    index,
    instruction: o.instruction,
    ...(o.quality ? { mode: o.quality } : {}),
    ...(o.model ? { model: o.model } : {}),
  };
}
