import { AMBIENT_PRESETS, CODE_SOURCE_MAX, checkCodeSource, MAX_FRAMES, NAMED_EASINGS, PRESET_NAMES, RECIPE_IDS, THEME_IDS, type ProjectDocumentData, type SceneElementData } from '@gerak/scene-spec';
import { locate } from '../canvas/elementOps';

type Draft = ProjectDocumentData;

/** Rentang nilai yang diterima (disalin dari skema Scene Spec). Di luar rentang = ditolak, bukan dijepit diam-diam. */
export const RANGES = {
  x: [-5000, 5000],
  y: [-5000, 5000],
  width: [0, 5000],
  height: [0, 5000],
  rotation: [-3600, 3600],
  scale: [0.05, 20],
  opacity: [0, 1],
  from: [0, MAX_FRAMES],
  duration: [1, 36000],
  fontSize: [1, 1000],
  weight: [100, 900],
  strokeWidth: [0, 100],
  animDuration: [1, 3600],
  transitionDuration: [0, 180],
  sceneDuration: [0, 36000],
} as const satisfies Record<string, readonly [number, number]>;
export type RangeKey = keyof typeof RANGES;

export const inRange = (key: RangeKey, value: number): boolean => Number.isFinite(value) && value >= RANGES[key][0] && value <= RANGES[key][1];

/** Pembatalan nilai tak valid ada di pemanggil (UI menampilkan pesan); semua setter ini juga menolaknya. */
const ok = (cond: boolean): boolean => cond;

export const TRANSFORM_FIELDS = ['x', 'y', 'width', 'height', 'rotation', 'scale', 'opacity'] as const;
export type TransformField = (typeof TRANSFORM_FIELDS)[number];

export function setTransformValue(doc: Draft, sceneId: string, elementId: string, field: TransformField, value: number): boolean {
  const el = locate(doc, sceneId, elementId)?.element;
  if (!el || el.locked === true || !inRange(field, value)) return false;
  if (el.transform[field] === value) return false;
  el.transform[field] = value;
  return true;
}

export function setElementTiming(doc: Draft, sceneId: string, elementId: string, field: 'from' | 'duration', value: number): boolean {
  const el = locate(doc, sceneId, elementId)?.element;
  if (!el || el.locked === true || !Number.isInteger(value) || !inRange(field, value)) return false;
  if (el[field] === value) return false;
  el[field] = value;
  return true;
}

export interface TextStylePatch {
  size?: number;
  weight?: number;
  align?: 'left' | 'center' | 'right';
  color?: string;
}

export function setTextStyle(doc: Draft, sceneId: string, elementId: string, patch: TextStylePatch): boolean {
  const el = locate(doc, sceneId, elementId)?.element;
  if (!el || el.locked === true || el.type !== 'text') return false;
  if (patch.size !== undefined && !inRange('fontSize', patch.size)) return false;
  if (patch.weight !== undefined && (!Number.isInteger(patch.weight) || !inRange('weight', patch.weight))) return false;
  let changed = false;
  for (const key of ['size', 'weight', 'align', 'color'] as const) {
    const next = patch[key];
    if (next !== undefined && el.style[key] !== next) {
      (el.style as Record<string, unknown>)[key] = next;
      changed = true;
    }
  }
  return ok(changed);
}

export interface ShapeStylePatch {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export function setShapeStyle(doc: Draft, sceneId: string, elementId: string, patch: ShapeStylePatch): boolean {
  const el = locate(doc, sceneId, elementId)?.element;
  if (!el || el.locked === true || el.type !== 'shape') return false;
  if (patch.strokeWidth !== undefined && !inRange('strokeWidth', patch.strokeWidth)) return false;
  let changed = false;
  for (const key of ['fill', 'stroke', 'strokeWidth'] as const) {
    const next = patch[key];
    if (next !== undefined && el[key] !== next) {
      (el as Record<string, unknown>)[key] = next;
      changed = true;
    }
  }
  return changed;
}

export const ENTRY_PRESETS = PRESET_NAMES.slice(0, PRESET_NAMES.indexOf('pulse'));
export const DEFAULT_ANIM_DURATION = 18;

export interface AnimationPatch {
  preset?: (typeof PRESET_NAMES)[number];
  duration?: number;
  easing?: string;
}

/** Animasi masuk/keluar elemen. `preset: 'none'` menghapus animasinya. */
export function setAnimation(doc: Draft, sceneId: string, elementId: string, kind: 'enter' | 'exit', patch: AnimationPatch): boolean {
  const el = locate(doc, sceneId, elementId)?.element;
  if (!el || el.locked === true) return false;
  if (patch.duration !== undefined && (!Number.isInteger(patch.duration) || !inRange('animDuration', patch.duration))) return false;
  if (patch.preset === 'none') {
    if (!el[kind]) return false;
    delete el[kind];
    return true;
  }
  if (patch.preset !== undefined && !(ENTRY_PRESETS as readonly string[]).includes(patch.preset)) return false;
  if (patch.easing !== undefined && !isEasing(patch.easing)) return false;
  const current = el[kind];
  if (!current && !patch.preset) return false; // belum ada animasi: ubah durasi/easing tak bermakna
  const next = { ...(current ?? { preset: patch.preset!, duration: DEFAULT_ANIM_DURATION }), ...(patch.preset ? { preset: patch.preset } : {}), ...(patch.duration !== undefined ? { duration: patch.duration } : {}), ...(patch.easing !== undefined ? { easing: patch.easing } : {}) } as NonNullable<SceneElementData['enter']>;
  if (current && JSON.stringify(current) === JSON.stringify(next)) return false;
  el[kind] = next;
  return true;
}

const BEZIER = /^cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/;
/** Easing bawaan, atau cubic-bezier dengan x1 dan x2 dalam 0..1 (aturan semantik skema). */
export function isEasing(value: string): boolean {
  if ((NAMED_EASINGS as readonly string[]).includes(value)) return true;
  const m = BEZIER.exec(value);
  return m !== null && [m[1], m[3]].every((x) => Number(x) >= 0 && Number(x) <= 1) && m.slice(1).every((n) => Number.isFinite(Number(n)));
}

// ---------- Adegan ----------
export function setSceneName(doc: Draft, sceneId: string, name: string): boolean {
  const scene = doc.scenes.find((s) => s.id === sceneId);
  const next = name.trim();
  if (!scene || next.length === 0 || next.length > 80 || next === scene.name) return false;
  scene.name = next;
  return true;
}

export function setSceneBackgroundColor(doc: Draft, sceneId: string, color: string): boolean {
  const scene = doc.scenes.find((s) => s.id === sceneId);
  if (!scene || scene.background.kind !== 'solid' || scene.background.color === color || !/^(#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?|\$[a-z][a-z0-9-]*)$/.test(color)) return false;
  scene.background.color = color;
  return true;
}

export function setDurationLocked(doc: Draft, sceneId: string, locked: boolean): boolean {
  const scene = doc.scenes.find((s) => s.id === sceneId);
  if (!scene || scene.durationLocked === locked) return false;
  scene.durationLocked = locked;
  return true;
}

export const TRANSITION_TYPES = ['cut', 'crossfade', 'slide', 'wipe', 'zoom', 'circle-reveal', 'glitch', 'page-turn', 'whip-pan', 'match-cut', 'ornament-wipe', 'ink-bleed', 'dip-to-color'] as const;
export const DIRECTIONAL_TRANSITIONS: readonly string[] = ['slide', 'wipe', 'whip-pan'];

export interface TransitionPatch {
  type?: (typeof TRANSITION_TYPES)[number];
  duration?: number;
  direction?: 'left' | 'right' | 'up' | 'down';
}

export function setSceneTransition(doc: Draft, sceneId: string, patch: TransitionPatch): boolean {
  const scene = doc.scenes.find((s) => s.id === sceneId);
  if (!scene) return false;
  if (patch.duration !== undefined && (!Number.isInteger(patch.duration) || !inRange('transitionDuration', patch.duration))) return false;
  // `match-cut` memerlukan id elemen target: dipilih lewat alur lain, bukan dari sini.
  if (patch.type === 'match-cut') return false;
  const current = scene.transitionIn;
  const type = patch.type ?? current?.type;
  if (!type) return false;
  const next = { type, duration: patch.duration ?? (patch.type === 'cut' ? 0 : (current?.duration ?? 15)), ...(DIRECTIONAL_TRANSITIONS.includes(type) ? { direction: patch.direction ?? current?.direction ?? 'left' } : {}) } as NonNullable<typeof scene.transitionIn>;
  if (current && JSON.stringify(current) === JSON.stringify(next)) return false;
  scene.transitionIn = next;
  return true;
}

export function setStoryboardNarration(doc: Draft, storyboardId: string, text: string): boolean {
  const card = doc.storyboard.find((c) => c.id === storyboardId);
  if (!card || text.length > 3000 || card.narration === text) return false;
  card.narration = text;
  return true;
}

export function setSceneRecipe(doc: Draft, sceneId: string, recipe: string): boolean {
  const scene = doc.scenes.find((s) => s.id === sceneId);
  if (!scene || !(RECIPE_IDS as readonly string[]).includes(recipe) || scene.recipe === recipe) return false;
  scene.recipe = recipe as (typeof RECIPE_IDS)[number];
  return true;
}

export const TEXTURE_KINDS = ['none', 'paper', 'parchment', 'canvas', 'concrete'] as const;
export type TextureKind = (typeof TEXTURE_KINDS)[number];

export interface SceneLookPatch {
  grainAmount?: number;
  vignetteStrength?: number;
  bloomIntensity?: number;
  textureKind?: TextureKind;
  textureOpacity?: number;
}

const isUnit = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n) && n >= 0 && n <= 1;

export function setSceneLook(doc: Draft, sceneId: string, patch: SceneLookPatch): boolean {
  const scene = doc.scenes.find((s) => s.id === sceneId);
  if (!scene) return false;
  if (patch.grainAmount !== undefined && !isUnit(patch.grainAmount)) return false;
  if (patch.vignetteStrength !== undefined && !isUnit(patch.vignetteStrength)) return false;
  if (patch.bloomIntensity !== undefined && (!Number.isFinite(patch.bloomIntensity) || patch.bloomIntensity < 0 || patch.bloomIntensity > 3)) return false;
  if (patch.textureOpacity !== undefined && !isUnit(patch.textureOpacity)) return false;
  if (patch.textureKind !== undefined && !TEXTURE_KINDS.includes(patch.textureKind)) return false;

  const look = (scene.look ??= {});
  let changed = false;

  if (patch.grainAmount !== undefined) {
    const cur = look.grain;
    if (!cur || cur.amount !== patch.grainAmount) {
      look.grain = { amount: patch.grainAmount, size: cur?.size ?? 1.2, animated: cur?.animated ?? true };
      changed = true;
    }
  }
  if (patch.vignetteStrength !== undefined) {
    const cur = look.vignette;
    if (!cur || cur.strength !== patch.vignetteStrength) {
      look.vignette = { strength: patch.vignetteStrength, softness: cur?.softness ?? 0.6, ...(cur?.color ? { color: cur.color } : {}) };
      changed = true;
    }
  }
  if (patch.bloomIntensity !== undefined) {
    const cur = look.bloom;
    if (!cur || cur.intensity !== patch.bloomIntensity) {
      look.bloom = { threshold: cur?.threshold ?? 0.75, intensity: patch.bloomIntensity };
      changed = true;
    }
  }
  if (patch.textureKind !== undefined || patch.textureOpacity !== undefined) {
    const cur = look.texture;
    const nextKind = patch.textureKind ?? cur?.kind ?? 'none';
    const nextOpacity = patch.textureOpacity ?? cur?.opacity ?? (nextKind === 'none' ? 0 : 0.25);
    if (!cur || cur.kind !== nextKind || cur.opacity !== nextOpacity) {
      look.texture = { kind: nextKind, opacity: nextOpacity };
      changed = true;
    }
  }
  return changed;
}

export const MAX_AMBIENT_PER_SCENE = 12;

export function addSceneAmbient(doc: Draft, sceneId: string, preset: string): boolean {
  const scene = doc.scenes.find((s) => s.id === sceneId);
  if (!scene || !(AMBIENT_PRESETS as readonly string[]).includes(preset) || scene.ambient.length >= MAX_AMBIENT_PER_SCENE) return false;
  scene.ambient.push({ preset: preset as (typeof AMBIENT_PRESETS)[number], intensity: 0.5 });
  return true;
}

export function setSceneAmbientIntensity(doc: Draft, sceneId: string, index: number, intensity: number): boolean {
  const scene = doc.scenes.find((s) => s.id === sceneId);
  const item = scene && Number.isInteger(index) ? scene.ambient[index] : undefined;
  if (!item || !isUnit(intensity) || item.intensity === intensity) return false;
  item.intensity = intensity;
  return true;
}

export function removeSceneAmbient(doc: Draft, sceneId: string, index: number): boolean {
  const scene = doc.scenes.find((s) => s.id === sceneId);
  if (!scene || !Number.isInteger(index) || index < 0 || index >= scene.ambient.length) return false;
  scene.ambient.splice(index, 1);
  return true;
}

// ---------- Proyek ----------
export function setProjectTitle(doc: Draft, title: string): boolean {
  const next = title.trim();
  if (next.length === 0 || next.length > 120 || next === doc.meta.title) return false;
  doc.meta.title = next;
  return true;
}

export function setThemeId(doc: Draft, themeId: string): boolean {
  if (!(THEME_IDS as readonly string[]).includes(themeId) || doc.settings.themeId === themeId) return false;
  doc.settings.themeId = themeId as (typeof THEME_IDS)[number];
  return true;
}

export function setCaptionsEnabled(doc: Draft, enabled: boolean): boolean {
  if (doc.captions.enabled === enabled) return false;
  doc.captions.enabled = enabled;
  return true;
}

export function setCaptionPosition(doc: Draft, position: 'bottom' | 'center' | 'top'): boolean {
  if (doc.captions.style.position === position) return false;
  doc.captions.style.position = position;
  return true;
}

/** Nilai props elemen code; tipe harus sama dengan nilai lama (angka tetap angka, dst.). */
export function setCodeProp(doc: Draft, sceneId: string, elementId: string, name: string, value: number | string | boolean): boolean {
  const el = locate(doc, sceneId, elementId)?.element;
  if (!el || el.locked === true || el.type !== 'code') return false;
  const prop = el.props?.find((p) => p.name === name);
  if (!prop || typeof prop.value !== typeof value || prop.value === value) return false;
  if (typeof value === 'number' && !Number.isFinite(value)) return false;
  if (typeof value === 'string' && value.length > 200) return false;
  prop.value = value;
  return true;
}

/** Sumber elemen code; ditolak bila tidak lolos cek sintaks/token terlarang atau melebihi batas. */
export function setCodeSource(doc: Draft, sceneId: string, elementId: string, source: string): boolean {
  const el = locate(doc, sceneId, elementId)?.element;
  if (!el || el.locked === true || el.type !== 'code') return false;
  if (source.length === 0 || source.length > CODE_SOURCE_MAX || checkCodeSource(source) !== undefined || el.source === source) return false;
  el.source = source;
  return true;
}

