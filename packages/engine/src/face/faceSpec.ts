import type { SceneElementData } from '@gerak/scene-spec';

type Face = Extract<SceneElementData, { type: 'face' }>;
export type Eyes = NonNullable<Face['eyes']>;
export type Mouth = NonNullable<Face['mouth']>;
export type Accessory = NonNullable<Face['accessory']>;
export type Expression = Face['expression'];

export interface BrowPose {
  /** Derajat kemiringan sisi dalam alis ke atas (mengerut khawatir > 0); negatif = marah/turun. */
  tilt: number;
  /** Alis terangkat dalam unit (viewBox 100). */
  raise: number;
  /** Hanya alis kanan yang terangkat (penasaran). */
  rightOnly?: boolean;
}

export interface FaceSpec {
  eyes: Eyes;
  mouth: Mouth;
  brows: boolean;
  browPose: BrowPose;
  cheeks: boolean;
  accessory: Accessory;
  /** Skala mata (mata kaget lebih besar). */
  eyeScale: number;
  /** Mata kanan dipaksa tertutup (mengedip tahan, ekspresi wink). */
  winkRight: boolean;
  /** Mulut cemberut (melengkung ke bawah) bila bentuknya `flat`. */
  frown: boolean;
}

interface Preset {
  eyes: Eyes;
  mouth: Mouth;
  brows: boolean;
  browPose: BrowPose;
  cheeks: boolean;
  accessory: Accessory;
  eyeScale: number;
  winkRight: boolean;
  frown: boolean;
}

/** 7 ekspresi preset (docs/10 §5.3). Properti elemen (`eyes`, `mouth`, `brows`, `cheeks`, `accessory`) menimpa preset. */
export const EXPRESSION_PRESETS: Record<Expression, Preset> = {
  happy: { eyes: 'dot', mouth: 'smile', brows: false, browPose: { tilt: 0, raise: 0 }, cheeks: true, accessory: 'none', eyeScale: 1, winkRight: false, frown: false },
  excited: { eyes: 'star', mouth: 'open', brows: false, browPose: { tilt: 0, raise: 2 }, cheeks: true, accessory: 'none', eyeScale: 1.05, winkRight: false, frown: false },
  curious: { eyes: 'oval', mouth: 'o', brows: true, browPose: { tilt: 0, raise: 5, rightOnly: true }, cheeks: false, accessory: 'none', eyeScale: 1, winkRight: false, frown: false },
  surprised: { eyes: 'oval', mouth: 'o', brows: true, browPose: { tilt: 0, raise: 8 }, cheeks: false, accessory: 'none', eyeScale: 1.25, winkRight: false, frown: false },
  wink: { eyes: 'dot', mouth: 'smile', brows: false, browPose: { tilt: 0, raise: 0 }, cheeks: true, accessory: 'none', eyeScale: 1, winkRight: true, frown: false },
  worried: { eyes: 'dot', mouth: 'flat', brows: true, browPose: { tilt: 16, raise: 3 }, cheeks: false, accessory: 'none', eyeScale: 1, winkRight: false, frown: true },
  cool: { eyes: 'dot', mouth: 'smile', brows: false, browPose: { tilt: -4, raise: 0 }, cheeks: false, accessory: 'sunglasses', eyeScale: 1, winkRight: false, frown: false },
};

export function faceSpec(el: Pick<Face, 'expression' | 'eyes' | 'mouth' | 'brows' | 'cheeks' | 'accessory'>): FaceSpec {
  const p = EXPRESSION_PRESETS[el.expression];
  return {
    eyes: el.eyes ?? p.eyes,
    mouth: el.mouth ?? p.mouth,
    brows: el.brows ?? p.brows,
    browPose: p.browPose,
    cheeks: el.cheeks ?? p.cheeks,
    accessory: el.accessory ?? p.accessory,
    eyeScale: p.eyeScale,
    // Wink hanya berarti bila mata terbuka/berbentuk bulat; mata `happy-arc` sudah "tertutup".
    winkRight: p.winkRight,
    frown: p.frown,
  };
}
