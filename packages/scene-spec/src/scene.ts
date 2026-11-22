import { z } from 'zod';
import { AmbientPreset, Background, Camera2D, LookOverride, MotionStyle, Stage3D, Transition } from './style';
import { LLMSceneElement, SceneElement } from './elements';
import { Color, Frame, Id, Iso, Unit } from './primitives';

export const RECIPE_IDS = [
  'hero-landscape-title', 'object-spotlight', 'big-number', 'map-journey', 'versus-compare', 'timeline-strip',
  'character-explain', 'inscription-reveal', 'cutaway-diagram', 'list-cards', 'quote-kinetic', 'outro-cta',
] as const;
export const RecipeId = z.enum(RECIPE_IDS);

export const LAYOUT_HINTS = ['title', 'split', 'list', 'stat', 'quote', 'diagram', 'map', 'character', 'fullscreen-visual'] as const;

export const StoryboardScene = z.strictObject({
  id: Id,
  order: z.number().int().min(0).max(200),
  title: z.string().min(1).max(80),
  /** Teks yang dibacakan VO ('' bila tanpa narasi). */
  narration: z.string().max(3000),
  onScreenText: z.string().max(300).optional(),
  /** Deskripsi visual bahasa natural untuk AI tahap animasi. */
  visualIntent: z.string().min(1).max(1000),
  layoutHint: z.enum(LAYOUT_HINTS).optional(),
  targetDurationSec: z.number().min(1).max(120),
  status: z.enum(['draft', 'approved', 'generating', 'ready', 'error']),
});

export const SCENE_DURATION_MAX = 36000;

export const Scene = z.strictObject({
  id: Id,
  storyboardId: Id,
  name: z.string().min(1).max(80),
  recipe: RecipeId,
  durationInFrames: z.number().int().min(1).max(SCENE_DURATION_MAX),
  /** true = durasi tidak mengikuti panjang voiceover. */
  durationLocked: z.boolean(),
  background: Background,
  sceneKit: z.strictObject({ kitId: z.string().min(1).max(80), variant: z.string().max(60).optional() }).optional(),
  atmosphere: z.strictObject({ color: Color, strength: Unit, fog: z.boolean().optional() }).optional(),
  lighting: z
    .strictObject({
      preset: z.enum(['day', 'golden-hour', 'sunset', 'night-moon', 'interior-warm', 'studio']),
      direction: z.number().min(0).max(360).optional(),
    })
    .optional(),
  look: LookOverride.optional(),
  motionStyle: MotionStyle.optional(),
  ambient: z.array(AmbientPreset).max(12),
  camera: Camera2D.optional(),
  stage3d: Stage3D.optional(),
  /** Urutan = z-order (indeks 0 paling belakang). */
  elements: z.array(SceneElement).max(120),
  transitionIn: Transition.optional(),
  /** Catatan AI/pengguna; tidak dirender. */
  notes: z.string().max(1000).optional(),
  generatedBy: z.strictObject({ provider: z.string().max(60), model: z.string().max(120), at: Iso }).optional(),
  validation: z.strictObject({ warnings: z.array(z.string().max(300)).max(50) }).optional(),
});

/**
 * Bentuk adegan yang diminta dari LLM (Stage ANIMATE). `id`, `storyboardId`, `generatedBy`, dan
 * `validation` diisi sistem; grup tidak rekursif (lihat LLMSceneElement).
 */
export const LLMScene = Scene.omit({ id: true, storyboardId: true, generatedBy: true, validation: true }).extend({
  elements: z.array(LLMSceneElement).max(120),
});
export type LLMSceneData = z.infer<typeof LLMScene>;

export type StoryboardSceneData = z.infer<typeof StoryboardScene>;
export type SceneData = z.infer<typeof Scene>;
export { Frame };
