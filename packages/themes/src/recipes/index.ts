import { choreographScene, type SceneData } from '@gerak/scene-spec';
import { bigNumber } from './_recipes/bigNumber';
import { characterExplain } from './_recipes/characterExplain';
import { cutawayDiagram } from './_recipes/cutawayDiagram';
import { heroLandscapeTitle } from './_recipes/heroLandscapeTitle';
import { inscriptionReveal } from './_recipes/inscriptionReveal';
import { listCards } from './_recipes/listCards';
import { mapJourney } from './_recipes/mapJourney';
import { objectSpotlight } from './_recipes/objectSpotlight';
import { outroCta } from './_recipes/outroCta';
import { quoteKinetic } from './_recipes/quoteKinetic';
import { timelineStrip } from './_recipes/timelineStrip';
import { versusCompare } from './_recipes/versusCompare';
import type { RecipeContext } from './kit';
import type { RecipeDefinition, RecipeId } from './types';

export * from './kit';
export * from './types';
export type { HeroLandscapeTitleSlots } from './_recipes/heroLandscapeTitle';
export type { ObjectSpotlightSlots } from './_recipes/objectSpotlight';
export type { BigNumberSlots } from './_recipes/bigNumber';
export type { MapJourneySlots } from './_recipes/mapJourney';
export type { VersusCompareSlots, VersusSide } from './_recipes/versusCompare';
export type { TimelineStripSlots, TimelinePoint } from './_recipes/timelineStrip';
export type { CharacterExplainSlots } from './_recipes/characterExplain';
export type { InscriptionRevealSlots } from './_recipes/inscriptionReveal';
export type { CutawayDiagramSlots } from './_recipes/cutawayDiagram';
export type { ListCardsSlots, CardItem } from './_recipes/listCards';
export type { QuoteKineticSlots } from './_recipes/quoteKinetic';
export type { OutroCtaSlots } from './_recipes/outroCta';

/** Ke-12 recipe bawaan (docs/10 §2), menurut id. */
export const RECIPES = {
  'hero-landscape-title': heroLandscapeTitle,
  'object-spotlight': objectSpotlight,
  'big-number': bigNumber,
  'map-journey': mapJourney,
  'versus-compare': versusCompare,
  'timeline-strip': timelineStrip,
  'character-explain': characterExplain,
  'inscription-reveal': inscriptionReveal,
  'cutaway-diagram': cutawayDiagram,
  'list-cards': listCards,
  'quote-kinetic': quoteKinetic,
  'outro-cta': outroCta,
} as const satisfies Record<RecipeId, RecipeDefinition<never>>;

type SlotsOf<I extends RecipeId> = Parameters<(typeof RECIPES)[I]['build']>[0];

export interface RecipeSceneMeta {
  id: string;
  storyboardId: string;
  name: string;
}

/**
 * Menyusun adegan lengkap dari isi slot sebuah recipe: layout menurut rasio kanvas, urutan masuk ber-stagger,
 * easing non-linear, depth berlapis, ambient, kamera drift, dan treatment judul dari tema. Hasilnya adegan valid
 * (sama bentuknya dengan keluaran AI) yang lolos `lintSceneQuality` di semua rasio (diuji).
 */
export function buildRecipeScene<I extends RecipeId>(recipe: I, slots: SlotsOf<I>, ctx: RecipeContext, meta: RecipeSceneMeta): SceneData {
  const def = RECIPES[recipe] as unknown as RecipeDefinition<SlotsOf<I>>;
  const parts = def.build(slots, ctx);
  const scene: SceneData = {
    id: meta.id,
    storyboardId: meta.storyboardId,
    name: meta.name,
    recipe,
    durationInFrames: ctx.durationInFrames,
    durationLocked: false,
    background: parts.background ?? { kind: 'solid', color: '$bg' },
    ...(parts.atmosphere ? { atmosphere: parts.atmosphere } : {}),
    ...(parts.lighting ? { lighting: parts.lighting } : {}),
    ...(ctx.theme.look ? { look: ctx.theme.look } : {}),
    ambient: parts.ambient,
    camera: parts.camera,
    elements: parts.elements,
  };
  // Recipe hanya menata komposisi; ritme (momen sepanjang adegan + gerak berkelanjutan) dari koreografi bersama.
  return choreographScene(scene, ctx.fps).scene;
}

/** Ringkasan recipe untuk prompt (`RECIPES:` di scene.system.md): id, slot, dan kamera. */
export function recipeCatalogDoc(): string {
  return Object.values(RECIPES)
    .map((r) => `${r.id}: ${r.title}. Slots: ${r.slots.map((s) => `${s.name}${s.required ? '' : '?'}(${s.kind})`).join(', ')}. Camera: ${r.cameraNote}.`)
    .join(' | ');
}
