import { z } from 'zod';
import { Color, Coord, Frame, Id, Size, Unit, Vec2, Vec3 } from './primitives';

// ---------- Look & Ambient ----------
export const LookOverride = z.strictObject({
  grain: z.strictObject({ amount: Unit, size: z.number().min(0.1).max(10), animated: z.boolean() }),
  texture: z.strictObject({ kind: z.enum(['paper', 'parchment', 'canvas', 'concrete', 'none']), opacity: Unit }),
  vignette: z.strictObject({ strength: Unit, softness: Unit, color: Color.optional() }),
  colorGrade: z.strictObject({
    lut: z.string().max(80).optional(),
    lift: Vec3.optional(),
    gamma: Vec3.optional(),
    gain: Vec3.optional(),
    saturation: z.number().min(0).max(3).optional(),
  }),
  bloom: z.strictObject({ threshold: Unit, intensity: z.number().min(0).max(3) }),
  lightLeak: z.strictObject({ position: Vec2, color: Color, intensity: Unit }),
  dustScratches: z.strictObject({ density: Unit }),
  chromatic: z.strictObject({ amount: z.number().min(0).max(1) }),
  depthOfField: z.strictObject({ focusDepth: Unit, strength: Unit }),
  motionBlur: z.strictObject({ samples: z.union([z.literal(1), z.literal(4), z.literal(8)]), shutter: Unit }),
}).partial();

export const AMBIENT_PRESETS = [
  'water-shimmer', 'waves-layered', 'clouds-drift', 'sway', 'bob', 'breathe', 'light-flicker', 'god-rays', 'birds',
  'particles-dust', 'particles-embers', 'particles-ash', 'particles-snow', 'particles-fireflies',
  'particles-stars', 'particles-petals', 'particles-bubbles', 'particles-rain',
] as const;

export const AmbientPreset = z.strictObject({
  preset: z.enum(AMBIENT_PRESETS),
  /** Id elemen (untuk sway/bob/breathe); kosong = seluruh adegan. */
  target: Id.optional(),
  intensity: Unit,
  depth: Unit.optional(),
  region: z.strictObject({ x: Coord, y: Coord, width: Size, height: Size }).optional(),
});

// ---------- Gaya Gerak ----------
const Vibe = z.number().min(0).max(100);
export const MotionStyle = z.strictObject({
  vibe: z.strictObject({ energy: Vibe, mood: Vibe, tempo: Vibe, camera: Vibe, density: Vibe, texture: Vibe }),
  presetId: z.string().max(60).optional(),
  beatSync: z.strictObject({ cuts: z.boolean(), emphasis: z.boolean(), pulse: z.boolean() }).optional(),
});

// ---------- Latar, kamera, 3D, transisi ----------
export const Background = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('solid'), color: Color }),
  z.strictObject({
    kind: z.literal('gradient'),
    stops: z.array(z.strictObject({ color: Color, pos: Unit })).min(2).max(8),
    angle: z.number().min(0).max(360),
    animate: z.enum(['shift', 'none']).optional(),
  }),
  z.strictObject({
    kind: z.literal('pattern'),
    pattern: z.enum(['dots', 'grid', 'stripes', 'waves', 'confetti']),
    color: Color,
    bg: Color,
    scale: z.number().min(0.1).max(10),
    drift: z.number().min(-10).max(10).optional(),
  }),
  z.strictObject({
    kind: z.literal('texture'),
    texture: z.enum(['paper', 'chalkboard', 'parchment', 'noise']),
    tint: Color.optional(),
  }),
  z.strictObject({ kind: z.literal('image'), assetId: Id, blur: z.number().min(0).max(100).optional(), dim: Unit.optional() }),
]);

export const Camera2D = z.strictObject({
  keyframes: z
    .array(z.strictObject({ frame: Frame, x: Coord, y: Coord, zoom: z.number().min(0.1).max(10), rotation: z.number().min(-360).max(360).optional() }))
    .min(1)
    .max(64),
});

export const Stage3D = z.strictObject({
  camera: z.strictObject({
    type: z.enum(['perspective', 'orthographic']),
    fov: z.number().min(10).max(120).optional(),
    position: Vec3,
    lookAt: Vec3,
    move: z.enum(['orbit', 'dolly-in', 'pan', 'none']).optional(),
    moveAmount: z.number().min(0).max(10).optional(),
  }),
  lights: z.enum(['studio-soft', 'sunset', 'night', 'flat', 'dramatic']),
  environment: z.enum(['none', 'floor', 'grid', 'sky']).optional(),
  fog: z.strictObject({ color: Color, near: z.number().min(0), far: z.number().min(0) }).optional(),
});

export const Transition = z.strictObject({
  type: z.enum([
    'cut', 'crossfade', 'slide', 'wipe', 'zoom', 'circle-reveal', 'glitch', 'page-turn',
    'whip-pan', 'match-cut', 'ornament-wipe', 'ink-bleed', 'dip-to-color',
  ]),
  duration: z.number().int().min(0).max(180),
  direction: z.enum(['left', 'right', 'up', 'down']).optional(),
  /** Id elemen untuk `match-cut`. */
  matchElement: Id.optional(),
});

export type LookOverrideData = z.infer<typeof LookOverride>;
export type AmbientPresetData = z.infer<typeof AmbientPreset>;
export type MotionStyleData = z.infer<typeof MotionStyle>;
export type BackgroundData = z.infer<typeof Background>;
export type Camera2DData = z.infer<typeof Camera2D>;
export type Stage3DData = z.infer<typeof Stage3D>;
export type TransitionData = z.infer<typeof Transition>;
