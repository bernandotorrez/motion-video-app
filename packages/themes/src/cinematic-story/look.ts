import type { LookOverrideData } from '@gerak/scene-spec';

export const cinematicLook: LookOverrideData = {
  grain: { amount: 0.16, size: 1.4, animated: true },
  texture: { kind: 'parchment', opacity: 0.08 },
  vignette: { strength: 0.42, softness: 0.65, color: '#050B14' },
  colorGrade: { lut: 'cinematic-warm', saturation: 1.06 },
  bloom: { threshold: 0.68, intensity: 0.45 },
  motionBlur: { samples: 4, shutter: 0.5 },
};
