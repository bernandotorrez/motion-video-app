import type { AmbientPresetData, AnimationPresetData, EasingName, KeyframeData, SceneElementData } from '@gerak/scene-spec';
import type { MappedMotionStyle } from '../motionStyle/map';
import { applyAmbient } from '../ambient/targetMotion';
import { getEasing } from '../time/easing';
import { interpolate, interpolateColor } from '../time/interpolate';
import { hashInts, hashString } from '../time/noise';
import { EMPHASIS_PRESETS, TRANSITION_PRESETS, type PresetEnv } from './presets';
import { clamp01, type ElementVisualState } from './state';

export interface ElementContext {
  /** Frame lokal adegan (boleh melewati durasi adegan saat adegan menjadi "keluar" dalam transisi). */
  frame: number;
  sceneDuration: number;
  fps: number;
  /** `settings.seed` proyek: sumber acak deterministik. */
  seed: number;
  /** Preset ambient yang berlaku pada elemen ini (sway/bob/breathe/light-flicker); lihat `presetsForElement`. */
  ambient?: readonly AmbientPresetData[] | undefined;
  /** Gaya gerak terkomputasi (Tempo/Energy/Texture, T-161). */
  motionStyle?: MappedMotionStyle | undefined;
}

const DEFAULT_ENTER_EASING: EasingName = 'easeOutCubic';
const DEFAULT_EXIT_EASING: EasingName = 'easeInCubic';
const DEFAULT_EMPHASIS_EASING: EasingName = 'easeInOutCubic';
const DEFAULT_KEYFRAME_EASING: EasingName = 'easeInOutCubic';
const HOLDS_AFTER_WINDOW: ReadonlySet<string> = new Set(['drift']);

function baseState(el: SceneElementData): ElementVisualState {
  const t = el.transform;
  return {
    visible: true,
    x: t.x,
    y: t.y,
    scale: t.scale ?? 1,
    rotation: t.rotation ?? 0,
    rotateY: 0,
    opacity: t.opacity ?? 1,
    blur: 0,
    width: t.width,
    height: t.height,
    drawProgress: undefined,
    clip: undefined,
    textReveal: undefined,
    highlight: undefined,
    glitch: 0,
    countUp: undefined,
    dashTravel: undefined,
    color: undefined,
    fill: undefined,
    value: undefined,
    enterProgress: 0,
    exitProgress: 0,
  };
}

function runPreset(
  table: typeof TRANSITION_PRESETS,
  spec: AnimationPresetData,
  s: ElementVisualState,
  env: Omit<PresetEnv, 'params'>,
): void {
  table[spec.preset]?.(s, { ...env, params: spec.params ?? {} });
}

// ---------- keyframe ----------
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Nilai keyframe pada `frame` (frame relatif adegan). Sebelum keyframe pertama → undefined (pakai dasar/
 * preset); sesudah yang terakhir → menahan nilai terakhir. Easing sebuah keyframe berlaku untuk segmen
 * yang DIMULAI di keyframe itu.
 */
function sampleKeyframes(frames: readonly KeyframeData[], frame: number): number | string | undefined {
  const first = frames[0];
  if (!first || frame < first.frame) return undefined;
  const last = frames[frames.length - 1]!;
  if (frame >= last.frame) return last.value;
  let i = 0;
  while (i < frames.length - 2 && frame >= frames[i + 1]!.frame) i++;
  const a = frames[i]!;
  const b = frames[i + 1]!;
  const easing = a.easing ?? DEFAULT_KEYFRAME_EASING;
  if (typeof a.value === 'number' && typeof b.value === 'number') {
    return interpolate(frame, [a.frame, b.frame], [a.value, b.value], { easing });
  }
  if (typeof a.value === 'string' && typeof b.value === 'string' && HEX.test(a.value) && HEX.test(b.value)) {
    return interpolateColor(a.value, b.value, getEasing(easing)(clamp01((frame - a.frame) / (b.frame - a.frame))));
  }
  return a.value; // token tema atau tipe campuran: tahan nilai sebelumnya sampai keyframe berikutnya
}

function applyKeyframes(el: SceneElementData, s: ElementVisualState, frame: number): void {
  const kf = el.keyframes;
  if (!kf) return;
  const num = (frames: readonly KeyframeData[] | undefined): number | undefined => {
    const v = frames ? sampleKeyframes(frames, frame) : undefined;
    return typeof v === 'number' ? v : undefined;
  };
  const str = (frames: readonly KeyframeData[] | undefined): string | undefined => {
    const v = frames ? sampleKeyframes(frames, frame) : undefined;
    return typeof v === 'string' ? v : undefined;
  };
  s.x = num(kf.x) ?? s.x;
  s.y = num(kf.y) ?? s.y;
  s.scale = num(kf.scale) ?? s.scale;
  s.rotation = num(kf.rotation) ?? s.rotation;
  s.opacity = num(kf.opacity) ?? s.opacity;
  s.width = num(kf.width) ?? s.width;
  s.height = num(kf.height) ?? s.height;
  s.blur = num(kf.blur) ?? s.blur;
  s.drawProgress = num(kf.drawProgress) ?? s.drawProgress;
  s.value = num(kf.value) ?? s.value;
  s.color = str(kf.color) ?? s.color;
  s.fill = str(kf.fill) ?? s.fill;
}

/**
 * Keadaan visual elemen pada frame lokal adegan. Urutan komposisi: dasar → masuk → penekanan → keluar →
 * keyframe (keyframe MENIMPA nilai hasil preset di rentangnya). Murni dan deterministik.
 */
export function elementState(el: SceneElementData, ctx: ElementContext): ElementVisualState {
  const s = baseState(el);
  const start = el.from;
  const holdEnd = el.duration !== undefined ? start + el.duration : Infinity; // tanpa durasi: bertahan sampai adegan usai (dan menahan saat transisi)
  const designedEnd = el.duration !== undefined ? start + el.duration : ctx.sceneDuration;

  if (ctx.frame < start) {
    s.visible = false;
    s.opacity = 0;
    return s;
  }
  if (ctx.frame >= holdEnd) {
    s.visible = false;
    s.opacity = 0;
    s.enterProgress = 1;
    s.exitProgress = 1;
    return s;
  }

  const salt = hashInts(ctx.seed, hashString(el.id));
  const env = (raw: number, p: number, windowFrames: number): Omit<PresetEnv, 'params'> => ({
    raw, p, fps: ctx.fps, seed: ctx.seed, frame: ctx.frame, salt, windowFrames,
  });

  const enterScale = ctx.motionStyle?.enterDurationScale ?? 1;
  const exitScale = ctx.motionStyle?.exitDurationScale ?? 1;

  // Masuk
  const enter = el.enter;
  if (enter && enter.preset !== 'none') {
    const enterDur = Math.max(1, enter.duration * enterScale);
    const raw = clamp01((ctx.frame - start) / enterDur);
    s.enterProgress = raw;
    if (raw < 1) runPreset(TRANSITION_PRESETS, enter, s, env(raw, getEasing(enter.easing ?? DEFAULT_ENTER_EASING)(raw), enterDur));
  } else {
    s.enterProgress = 1;
  }

  // Penekanan (default mulai setelah animasi masuk selesai)
  for (const emphasis of el.emphasis ?? []) {
    const windowStart = start + (emphasis.at ?? (enter ? enter.duration * enterScale : 0));
    if (ctx.frame < windowStart) continue;
    // Preset yang berpindah tempat (drift) menahan posisi akhirnya; lainnya kembali ke dasar setelah jendela.
    if (ctx.frame > windowStart + emphasis.duration && !HOLDS_AFTER_WINDOW.has(emphasis.preset)) continue;
    const raw = Math.min(1, (ctx.frame - windowStart) / emphasis.duration);
    runPreset(EMPHASIS_PRESETS, emphasis, s, env(raw, getEasing(emphasis.easing ?? DEFAULT_EMPHASIS_EASING)(raw), emphasis.duration));
  }

  // Keluar: p dibalik (1 → 0) sehingga tampilannya kebalikan dari animasi masuk preset yang sama.
  const exit = el.exit;
  if (exit && exit.preset !== 'none') {
    const exitDur = Math.max(1, exit.duration * exitScale);
    const exitStart = exit.at !== undefined ? start + exit.at : designedEnd - exitDur;
    if (ctx.frame >= exitStart) {
      const raw = clamp01((ctx.frame - exitStart) / exitDur);
      s.exitProgress = raw;
      if (raw >= 1) {
        s.visible = false;
        s.opacity = 0;
        return s;
      }
      runPreset(TRANSITION_PRESETS, exit, s, env(raw, 1 - getEasing(exit.easing ?? DEFAULT_EXIT_EASING)(raw), exitDur));
    }
  }

  applyKeyframes(el, s, ctx.frame);
  if (ctx.ambient && ctx.ambient.length > 0) applyAmbient(s, ctx.ambient, ctx.frame / ctx.fps, salt);
  return s;
}

/** Jeda masuk anak ke-`index` di dalam grup (properti `stagger` grup, dalam frame). */
export const staggerDelay = (group: { stagger?: number | undefined }, index: number): number => (group.stagger ?? 0) * index;
