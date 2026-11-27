import { z } from 'zod';
import { Frame } from './primitives';

export const NAMED_EASINGS = [
  'linear',
  'easeInQuad',
  'easeOutQuad',
  'easeInOutQuad',
  'easeInCubic',
  'easeOutCubic',
  'easeInOutCubic',
  'easeOutQuart',
  'easeInOutQuart',
  'easeOutExpo',
  'easeInOutExpo',
  'easeOutBack',
  'easeInOutBack',
  'easeOutElastic',
  'easeOutBounce',
  'easeInOutSine',
  'spring-soft',
  'spring-snappy',
  'spring-bouncy',
] as const;

const NUM = String.raw`-?(?:\d+\.?\d*|\.\d+)`;
const BEZIER = new RegExp(String.raw`^cubic-bezier\(\s*${NUM}\s*,\s*${NUM}\s*,\s*${NUM}\s*,\s*${NUM}\s*\)$`);

/** Nama easing bawaan atau `cubic-bezier(x1,y1,x2,y2)` (x1 dan x2 wajib 0..1, dicek di validasi semantik). */
export const EasingName = z.union([
  z.enum(NAMED_EASINGS),
  z.string().regex(BEZIER, 'Easing harus nama bawaan atau cubic-bezier(x1,y1,x2,y2)'),
]);

export const PRESET_NAMES = [
  // masuk / keluar
  'fade', 'slide', 'scale', 'pop', 'blur', 'rotate', 'flip', 'wipe', 'mask-reveal', 'typewriter',
  'word-by-word', 'char-cascade', 'draw-on', 'bounce', 'drop', 'elastic', 'zoom-through', 'glitch', 'none',
  // penekanan
  'pulse', 'wiggle', 'shake', 'float', 'spin', 'highlight-sweep', 'underline', 'count-up', 'heartbeat',
  // gerak berkelanjutan (v2): goyang terus, geser pelan, pola garis berjalan
  'sway', 'drift', 'dash-travel',
] as const;
export const PresetName = z.enum(PRESET_NAMES);

/**
 * Parameter preset. Sengaja objek bertipe tegas (bukan `record` bebas): structured output LLM tidak
 * mendukung `additionalProperties` selain false, dan nama parameter yang jelas membantu AI.
 */
export const AnimationParams = z.strictObject({
  direction: z.enum(['left', 'right', 'up', 'down']).optional(),
  /** Jarak geser awal (unit 0–1000). */
  distance: z.number().min(0).max(5000).optional(),
  /** Besaran umum: amplitudo goyang, kekuatan denyut, dll. */
  amount: z.number().min(0).max(1000).optional(),
  angle: z.number().min(-3600).max(3600).optional(),
  scaleFrom: z.number().min(0).max(50).optional(),
  /** Hz untuk shake/glitch; di atas 3 Hz dilaporkan lint kedipan (WCAG 2.3.1). */
  frequency: z.number().min(0).max(60).optional(),
});

export const AnimationPreset = z.strictObject({
  preset: PresetName,
  /** Frame relatif terhadap `from` elemen (untuk penekanan di tengah). */
  at: Frame.optional(),
  duration: z.number().int().min(1).max(3600),
  easing: EasingName.optional(),
  params: AnimationParams.optional(),
});

export const ANIMATABLE_PROPS = [
  'x', 'y', 'scale', 'rotation', 'opacity', 'width', 'height', 'color', 'fill', 'drawProgress', 'blur', 'value',
] as const;
export const AnimatableProp = z.enum(ANIMATABLE_PROPS);

export const Keyframe = z.strictObject({
  frame: Frame,
  value: z.union([z.number(), z.string()]),
  easing: EasingName.optional(),
});

/** Satu properti opsional per properti animasi (objek tegas, bukan record) agar kompatibel dengan structured output. */
export const Keyframes = z.strictObject(
  Object.fromEntries(ANIMATABLE_PROPS.map((p) => [p, z.array(Keyframe).min(1).max(64).optional()])) as {
    [P in (typeof ANIMATABLE_PROPS)[number]]: z.ZodOptional<z.ZodArray<typeof Keyframe>>;
  },
);

export type EasingName = z.infer<typeof EasingName>;
export type PresetName = z.infer<typeof PresetName>;
export type AnimationParamsData = z.infer<typeof AnimationParams>;
export type AnimationPresetData = z.infer<typeof AnimationPreset>;
export type AnimatableProp = z.infer<typeof AnimatableProp>;
export type KeyframeData = z.infer<typeof Keyframe>;
export type KeyframesData = z.infer<typeof Keyframes>;
