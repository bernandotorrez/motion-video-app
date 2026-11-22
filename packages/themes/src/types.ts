import type { EasingName, LookOverrideData, SceneData, SceneElementData, TEXT_TREATMENTS, THEME_IDS } from '@gerak/scene-spec';
import type { RecipeId } from './recipes/types';

export type ThemeId = (typeof THEME_IDS)[number];
export type ThemeCategory = '2d' | '3d' | 'kids' | 'typography' | 'data' | 'business' | 'artistic';
export type TextTreatment = (typeof TEXT_TREATMENTS)[number];
export type CaptionPreset = Extract<SceneElementData, { type: 'caption' }>['style']['preset'];
export type TransitionType = NonNullable<SceneData['transitionIn']>['type'];
export type PartMotionHint = 'sway' | 'bob' | 'spin' | 'flap' | 'blink' | 'flicker' | 'wave';

export interface PartSpec {
  id: string;
  pivot: readonly [number, number];
  motionHint: PartMotionHint;
}

export interface LibItem {
  id: string;
  kind: 'prop' | 'kit' | 'ornament' | 'svg' | 'lottie' | 'character' | 'texture' | 'lut';
  themeId?: ThemeId | undefined;
  tags: { id: readonly string[]; en: readonly string[] };
  description: string;
  parts?: readonly PartSpec[] | undefined;
  aspect?: number | undefined;
  poses?: readonly string[] | undefined;
  svg?: string | undefined;
  cube?: string | undefined;
  license: string;
  author: string;
}

export interface PropDef extends LibItem {
  kind: 'prop';
  parts: readonly PartSpec[];
  aspect: number;
  svg: string;
}

export interface SceneKitDef extends LibItem {
  kind: 'kit';
  parts: readonly PartSpec[];
  aspect: number;
  svg: string;
  variants?: readonly string[] | undefined;
}

export interface CharacterDef extends LibItem {
  kind: 'character';
  poses: readonly string[];
  parts: readonly PartSpec[];
  aspect: number;
  svg: string;
}

export interface ThemeFontMeta {
  family: string;
  source: 'bundled' | 'system-ofl';
  license: string;
}

export interface ThemeLibrary {
  props: readonly PropDef[];
  kits: readonly SceneKitDef[];
  ornaments: readonly LibItem[];
  svg: readonly LibItem[];
  lottie: readonly LibItem[];
  characters: readonly CharacterDef[];
  textures: readonly LibItem[];
  luts: readonly LibItem[];
}

export interface ThemeDefinition {
  id: ThemeId;
  name: { id: string; en: string };
  description: { id: string; en: string };
  category: ThemeCategory;
  tokens: {
    palette: Readonly<Record<string, string>>;
    fonts: { display: string; body: string; mono?: string | undefined };
    fontMeta?: Readonly<{ display: ThemeFontMeta; body: ThemeFontMeta }> | undefined;
    radius: number;
    strokeWidth: number;
  };
  motion: {
    description: string;
    easings: readonly EasingName[];
    enterFrames: number;
    exitFrames: number;
    stagger: number;
    transitions: readonly TransitionType[];
  };
  captionPreset: CaptionPreset;
  musicMoods: readonly string[];
  defaultVoiceStyle: string;
  requires3d: boolean;
  look: LookOverrideData;
  textTreatments: { headline: TextTreatment; body: TextTreatment; emphasis: TextTreatment };
  recipes: readonly RecipeId[];
  directorNotes: string;
  visualVocabulary: readonly string[];
  do: readonly string[];
  dont: readonly string[];
  styleGuide: string;
  fewShotScenes: readonly SceneData[];
  library: ThemeLibrary;
}
