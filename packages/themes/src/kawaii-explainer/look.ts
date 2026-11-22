import type { LookOverrideData } from '@gerak/scene-spec';

export const kawaiiLook: LookOverrideData = {
  grain: { amount: 0.06, size: 1.1, animated: true },
  texture: { kind: 'paper', opacity: 0.05 },
  vignette: { strength: 0.14, softness: 0.75, color: '#EBD7BF' },
  colorGrade: { lut: 'kawaii-pastel', saturation: 0.98 },
  bloom: { threshold: 0.78, intensity: 0.22 },
  motionBlur: { samples: 4, shutter: 0.4 },
};
