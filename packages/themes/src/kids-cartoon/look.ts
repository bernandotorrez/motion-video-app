import type { LookOverrideData } from '@gerak/scene-spec';

export const kidsLook: LookOverrideData = {
  grain: { amount: 0.03, size: 1, animated: false },
  texture: { kind: 'paper', opacity: 0.04 },
  vignette: { strength: 0.08, softness: 0.8, color: '#89C8EC' },
  colorGrade: { lut: 'kids-sunny', saturation: 1.06 },
  motionBlur: { samples: 4, shutter: 0.45 },
};
