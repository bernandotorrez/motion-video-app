import {
  canvasUnits,
  estimateTextBox,
  safeRect,
  type AmbientPresetData,
  type BackgroundData,
  type Camera2DData,
  type EasingName,
  type LookOverrideData,
  type Rect,
  type SceneData,
  type SceneElementData,
  type TEXT_TREATMENTS,
} from '@gerak/scene-spec';

type TextTreatment = (typeof TEXT_TREATMENTS)[number];

export type Aspect = '16:9' | '9:16' | '1:1' | '4:5';
export const ASPECT_SIZES: Record<Aspect, { width: number; height: number }> = {
  '16:9': { width: 1920, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
};

/** Bagian tema yang dipakai recipe (paket tema nyata, T-106, menyediakannya dari `ThemeDefinition`). */
export interface RecipeTheme {
  /** Token minimal: bg, bg2, ink, accent, surface. */
  colors: Readonly<Record<string, string>>;
  motion: { stagger: number; enterFrames: number; easing: EasingName };
  treatments: { headline: TextTreatment; body: TextTreatment; emphasis: TextTreatment };
  look?: LookOverrideData;
}

export const DEFAULT_RECIPE_THEME: RecipeTheme = {
  colors: { bg: '#0B1433', bg2: '#1F2F66', ink: '#F4EBD0', accent: '#FF9A52', surface: '#16224D' },
  motion: { stagger: 5, enterFrames: 24, easing: 'easeOutExpo' },
  treatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'gold-metal' },
};

export interface RecipeContext {
  aspect: Aspect;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  theme: RecipeTheme;
  /** Ukuran kanvas dalam unit (sisi pendek = 1000) dan area aman (docs/03 §4). */
  W: number;
  H: number;
  safe: Rect;
  /** Lebih tinggi daripada lebar (9:16, 4:5; 1:1 dianggap potret). */
  portrait: boolean;
}

export function makeContext(options: { aspect: Aspect; durationInFrames: number; fps?: number; theme?: RecipeTheme }): RecipeContext {
  const { width, height } = ASPECT_SIZES[options.aspect];
  const { w, h } = canvasUnits({ width, height });
  return {
    aspect: options.aspect, width, height, fps: options.fps ?? 30, durationInFrames: options.durationInFrames, theme: options.theme ?? DEFAULT_RECIPE_THEME,
    W: w, H: h, safe: safeRect({ width, height }), portrait: height >= width,
  };
}

/** Zona persegi panjang dalam unit kanvas dari pecahan area aman: `(fx, fy)` = sudut kiri-atas, `(fw, fh)` = ukuran. */
export interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Titik tengah. */
  cx: number;
  cy: number;
}
export function zone(ctx: RecipeContext, fx: number, fy: number, fw: number, fh: number): Zone {
  const sw = ctx.safe.right - ctx.safe.left;
  const sh = ctx.safe.bottom - ctx.safe.top;
  const x = ctx.safe.left + fx * sw;
  const y = ctx.safe.top + fy * sh;
  const w = fw * sw;
  const h = fh * sh;
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
}

const r = (n: number) => Math.round(n * 10) / 10;

/**
 * Ukuran teks terbesar (≤ `max`) yang muat di zona (≤ `maxLines` baris) menurut estimator yang SAMA dengan linter,
 * sehingga hasilnya pasti tidak diperingatkan keluar area aman.
 */
export function fitText(text: string, z: Zone, max: number, options: { maxLines?: number; lineHeight?: number } = {}): number {
  const maxLines = options.maxLines ?? 3;
  const lineHeight = options.lineHeight ?? 1.1;
  for (let size = max; size >= 20; size -= 2) {
    const box = estimateTextBox({ text, size, lineHeight, width: z.w, scale: 1, x: z.cx, y: z.cy, anchor: [0.5, 0.5] });
    const lines = Math.round((box.bottom - box.top) / (size * lineHeight));
    if (lines <= maxLines && box.bottom - box.top <= z.h) return size;
  }
  return 20;
}

/** Waktu masuk elemen ke-`i` dengan jeda stagger tema (jeda ≥ 3 frame agar lolos aturan stagger). */
export const enterAt = (ctx: RecipeContext, i: number, base = 0): number => base + i * Math.max(3, ctx.theme.motion.stagger);

type Anim = NonNullable<Extract<SceneElementData, { type: 'text' }>['enter']>;
export const enter = (ctx: RecipeContext, preset: Anim['preset'] = 'slide', params?: Anim['params']): Anim => ({
  preset,
  duration: ctx.theme.motion.enterFrames,
  easing: ctx.theme.motion.easing,
  ...(params ? { params } : {}),
});

export interface TextOptions {
  id: string;
  name: string;
  text: string;
  zone: Zone;
  /** Ukuran maksimum; mengecil sampai muat. */
  size: number;
  from: number;
  depth?: number;
  weight?: number;
  /** `headline` = treatment + penekanan kata kunci tema. */
  role: 'headline' | 'body';
  split?: 'word' | 'char' | 'line' | 'none';
  maxLines?: number;
  color?: string;
  preset?: Anim['preset'];
}

/** Elemen teks yang muat di zonanya, dengan treatment tema (judul: + `emphasisStyle`) dan masuk ber-easing. */
export function textElement(ctx: RecipeContext, o: TextOptions): SceneElementData {
  const size = fitText(o.text, o.zone, o.size, { maxLines: o.maxLines ?? 3 });
  const headline = o.role === 'headline';
  return {
    id: o.id, type: 'text', name: o.name, from: o.from, depth: o.depth ?? 0,
    text: o.text, maxWidth: r(o.zone.w), transform: { x: r(o.zone.cx), y: r(o.zone.cy), width: r(o.zone.w) },
    style: { font: headline ? '$display' : '$body', size, weight: headline ? 800 : 600, color: o.color ?? '$ink', align: 'center', lineHeight: 1.1, highlightColor: '$accent' },
    treatment: headline ? ctx.theme.treatments.headline : ctx.theme.treatments.body,
    ...(headline ? { emphasisStyle: { scale: 1.6, treatment: ctx.theme.treatments.emphasis } } : {}),
    ...(o.split ? { split: o.split } : {}),
    enter: enter(ctx, o.preset ?? 'slide', o.preset === undefined || o.preset === 'slide' ? { direction: 'up', distance: 60 } : undefined),
  } as SceneElementData;
}

/** Sumber ilustrasi di slot: id pustaka, atau permintaan untuk AI Illustrator (T-151). */
export type PropSource = { libraryId: string } | { request: string };

export interface HeroOptions {
  id: string;
  name: string;
  source: PropSource;
  zone: Zone;
  from: number;
  depth?: number;
  rimLight?: boolean;
  partMotion?: { part: string; preset: 'sway' | 'bob' | 'spin' | 'flap' | 'blink' | 'flicker' | 'wave'; amplitude: number; speed: number; phase?: number }[];
  preset?: Anim['preset'];
}

/** Ilustrasi utama di zonanya (lebar zona; tinggi mengikuti viewBox), lengkap dengan bayangan kedalaman. */
export function heroElement(ctx: RecipeContext, o: HeroOptions): SceneElementData {
  const depth = o.depth ?? 0.35;
  return {
    id: o.id, type: 'illustration', name: o.name, from: o.from, depth,
    transform: { x: r(o.zone.cx), y: r(o.zone.cy), width: r(Math.min(o.zone.w, o.zone.h * 1.4)), height: r(Math.min(o.zone.h, o.zone.w)) },
    source: o.source, rimLight: o.rimLight ?? true,
    ...(depth <= 0.5 ? { shadow: { kind: 'drop', opacity: 0.32, blur: 18, offset: [0, 12] } } : {}),
    ...(o.partMotion ? { partMotion: o.partMotion } : {}),
    enter: enter(ctx, o.preset ?? 'scale', o.preset === 'slide' ? { direction: 'up', distance: 80 } : undefined),
  } as SceneElementData;
}

/** Cahaya radial lembut di belakang (lapisan terjauh): menambah kedalaman atmosferik tanpa tepi keras. */
export function glowElement(ctx: RecipeContext, id: string, z: Zone, from = 0): SceneElementData {
  return {
    id, type: 'shape', shape: 'circle', name: 'Cahaya latar', from, depth: 0.95,
    transform: { x: r(z.cx), y: r(z.cy), width: r(Math.min(ctx.W, ctx.H) * 0.78), height: r(Math.min(ctx.W, ctx.H) * 0.78), opacity: 0.26 },
    fill: '$accent',
    keyframes: { blur: [{ frame: 0, value: 95 }] },
    enter: { preset: 'fade', duration: 30, easing: 'easeOutCubic' },
  } as SceneElementData;
}

export type CameraKind = 'push-in' | 'pull-out' | 'pan-x' | 'tilt' | 'orbit' | 'micro';
/** Drift kamera 1–6% (docs/10 §3): kamera tidak pernah benar-benar diam. */
export function drift(ctx: RecipeContext, kind: CameraKind, amount = 0.05): Camera2DData {
  const d = ctx.durationInFrames;
  const k = (frame: number, x: number, y: number, zoom: number) => ({ frame, x: r(x), y: r(y), zoom: Math.round(zoom * 1e3) / 1e3 });
  switch (kind) {
    case 'push-in': return { keyframes: [k(0, 0, 0, 1), k(d, 0, -ctx.H * 0.012, 1 + amount)] };
    case 'pull-out': return { keyframes: [k(0, 0, -ctx.H * 0.01, 1 + amount), k(d, 0, 0, 1)] };
    case 'pan-x': return { keyframes: [k(0, -ctx.W * 0.03, 0, 1.06), k(d, ctx.W * 0.03, 0, 1.06)] };
    case 'tilt': return { keyframes: [k(0, 0, ctx.H * 0.015, 1.04), k(d, 0, -ctx.H * 0.015, 1.04)] };
    case 'orbit': return { keyframes: [k(0, -ctx.W * 0.012, 0, 1.02), k(Math.round(d / 2), ctx.W * 0.012, -ctx.H * 0.006, 1.04), k(d, -ctx.W * 0.006, 0, 1.02)] };
    case 'micro': return { keyframes: [k(0, 0, 0, 1), k(d, ctx.W * 0.004, 0, 1.015)] };
  }
}

export const ambient = (preset: AmbientPresetData['preset'], intensity = 0.6, extra: Partial<AmbientPresetData> = {}): AmbientPresetData => ({ preset, intensity, ...extra });

export interface SceneParts {
  elements: SceneElementData[];
  ambient: AmbientPresetData[];
  camera: Camera2DData;
  background?: BackgroundData;
  atmosphere?: SceneData['atmosphere'];
  lighting?: SceneData['lighting'];
}

/** Latar gradien tema (atas gelap → bawah sedikit lebih terang). */
export const themeBackground = (): BackgroundData => ({ kind: 'gradient', stops: [{ color: '$bg', pos: 0 }, { color: '$bg2', pos: 1 }], angle: 180 });
