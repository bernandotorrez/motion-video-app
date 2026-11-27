import { z } from 'zod';
import { AnimationPreset, Keyframes } from './animation';
import { Color, Coord, FontRef, Frame, Id, Size, Unit, Vec2, Vec3 } from './primitives';
import { MotionStyle } from './style';

// ---------- Bagian yang dipakai banyak elemen ----------
export const Transform = z.strictObject({
  x: Coord,
  y: Coord,
  width: Size.optional(),
  height: Size.optional(),
  rotation: z.number().min(-3600).max(3600).optional(),
  scale: z.number().min(0).max(50).optional(),
  anchor: z.tuple([Unit, Unit]).optional(),
  opacity: Unit.optional(),
});

export const Shadow = z.strictObject({
  kind: z.enum(['contact', 'drop', 'long']),
  opacity: Unit,
  blur: z.number().min(0).max(200),
  offset: Vec2.optional(),
});

export const TEXT_TREATMENTS = [
  'gold-metal', 'ink-serif', 'chunky-sticker', 'poster-shadow', 'neon-tube', 'clean-bold', 'handwritten', 'label-tag',
] as const;
export const TextTreatment = z.enum(TEXT_TREATMENTS);

export const EXPRESSIONS = ['happy', 'excited', 'curious', 'surprised', 'wink', 'worried', 'cool'] as const;
export const Expression = z.enum(EXPRESSIONS);

export const TextStyle = z.strictObject({
  font: FontRef,
  size: z.number().min(1).max(1000),
  weight: z.number().int().min(100).max(900),
  color: Color,
  align: z.enum(['left', 'center', 'right']),
  lineHeight: z.number().min(0.5).max(3).optional(),
  letterSpacing: z.number().min(-50).max(200).optional(),
  stroke: z.strictObject({ color: Color, width: z.number().min(0).max(100) }).optional(),
  shadow: z.strictObject({ color: Color, blur: z.number().min(0).max(200), offsetX: Coord, offsetY: Coord }).optional(),
  highlightColor: Color.optional(),
});

export const CaptionStyle = z.strictObject({
  preset: z.enum(['clean', 'bold-pop', 'karaoke', 'boxed', 'kids']),
  position: z.enum(['bottom', 'center', 'top']),
  maxWordsPerLine: z.number().int().min(1).max(12),
  font: FontRef,
  color: Color,
  highlightColor: Color,
  bg: Color.optional(),
});

/** Bentuk dasar semua elemen. Properti khusus ditambahkan per `type`. */
const base = {
  id: Id,
  name: z.string().min(1).max(80),
  /** Frame mulai relatif ke awal adegan. */
  from: Frame,
  /** Default: sampai akhir adegan. */
  duration: z.number().int().min(1).max(36000).optional(),
  transform: Transform,
  /** 0 = paling dekat kamera, 1 = horizon (parallax, kabut, DoF). Default 0.3. */
  depth: Unit.optional(),
  shadow: Shadow.optional(),
  enter: AnimationPreset.optional(),
  exit: AnimationPreset.optional(),
  emphasis: z.array(AnimationPreset).max(8).optional(),
  keyframes: Keyframes.optional(),
  motionStyle: MotionStyle.optional(),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
  a11yLabel: z.string().max(300).optional(),
};

const exactlyOne = (keys: string[]) => (value: Record<string, unknown>) =>
  keys.filter((k) => value[k] !== undefined).length === 1;
const exactlyOneMsg = (keys: string[]) => ({ message: `Isi tepat satu dari: ${keys.join(', ')}` });

// ---------- Elemen non-grup ----------
export const TextElement = z.strictObject({
  ...base,
  type: z.literal('text'),
  text: z.string().min(1).max(2000),
  style: TextStyle,
  treatment: TextTreatment.optional(),
  emphasisStyle: z.strictObject({ scale: z.number().min(1).max(4), treatment: TextTreatment }).optional(),
  split: z.enum(['none', 'word', 'char', 'line']).optional(),
  maxWidth: Size.optional(),
});

export const PART_MOTIONS = ['sway', 'bob', 'spin', 'flap', 'blink', 'flicker', 'wave'] as const;
export const IllustrationElement = z.strictObject({
  ...base,
  type: z.literal('illustration'),
  /** `libraryId` (pustaka), `assetId` (aset proyek), atau `request` (minta AI Illustrator menggambar, T-151). */
  source: z.union([
    z.strictObject({ libraryId: z.string().min(1).max(120) }),
    z.strictObject({ assetId: Id }),
    z.strictObject({ request: z.string().min(3).max(300) }),
  ]),
  /** Menimpa warna bagian ilustrasi: `name` = nama variabel palet pada SVG prop (mis. `primary`). */
  palette: z.array(z.strictObject({ name: z.string().min(1).max(40), color: Color })).max(16).optional(),
  partMotion: z
    .array(
      z.strictObject({
        part: z.string().regex(/^part-[a-z0-9-]+$/, 'Nama bagian harus berawalan part- (huruf kecil, angka, -)'),
        preset: z.enum(PART_MOTIONS),
        amplitude: z.number().min(0).max(360),
        speed: z.number().min(0).max(20),
        phase: z.number().min(-100).max(100).optional(),
      }),
    )
    .max(16)
    .optional(),
  drawOn: z.boolean().optional(),
  rimLight: z.boolean().optional(),
});

export const FaceElement = z.strictObject({
  ...base,
  type: z.literal('face'),
  /** Id elemen yang diberi wajah. */
  attachTo: Id,
  /** Posisi wajah di bounding box target (0..1). */
  anchor: z.tuple([Unit, Unit]),
  expression: Expression,
  eyes: z.enum(['dot', 'oval', 'happy-arc', 'star']).optional(),
  mouth: z.enum(['smile', 'open', 'o', 'talk-cycle', 'flat']).optional(),
  brows: z.boolean().optional(),
  cheeks: z.boolean().optional(),
  accessory: z.enum(['sunglasses', 'hat', 'none']).optional(),
  talking: z.boolean().optional(),
});

export const OrnamentElement = z.strictObject({
  ...base,
  type: z.literal('ornament'),
  libraryId: z.string().min(1).max(120),
  drawOn: z.boolean().optional(),
  color: Color.optional(),
});

export const RouteElement = z.strictObject({
  ...base,
  type: z.literal('route'),
  points: z.array(Vec2).min(2).max(64),
  style: z.enum(['dashed', 'dotted', 'solid']),
  progress: Unit.optional(),
  /** Id elemen yang bergerak mengikuti jalur. */
  traveler: Id.optional(),
  color: Color.optional(),
  strokeWidth: z.number().min(0.5).max(100).optional(),
});

export const ShapeElement = z.strictObject({
  ...base,
  type: z.literal('shape'),
  shape: z.enum(['rect', 'circle', 'ellipse', 'line', 'arrow', 'polygon', 'star', 'blob']),
  fill: Color.optional(),
  stroke: Color.optional(),
  strokeWidth: z.number().min(0).max(100).optional(),
  radius: z.number().min(0).max(1000).optional(),
  points: z.array(Vec2).min(3).max(64).optional(),
  drawProgress: Unit.optional(),
});

export const ImageElement = z.strictObject({
  ...base,
  type: z.literal('image'),
  assetId: Id,
  fit: z.enum(['cover', 'contain']),
  radius: z.number().min(0).max(1000).optional(),
  filter: z.enum(['none', 'grayscale', 'sepia', 'blur']).optional(),
});

export const SVG_MAX_BYTES = 8 * 1024;
export const SvgElement = z
  .strictObject({
    ...base,
    type: z.literal('svg'),
    markup: z.string().min(1).max(SVG_MAX_BYTES).optional(),
    assetId: z.string().min(1).max(120).optional(),
    colorize: Color.optional(),
    drawOn: z.boolean().optional(),
  })
  .refine(exactlyOne(['markup', 'assetId']), exactlyOneMsg(['markup', 'assetId']));

/** Batas elemen `code` (docs/superpowers/specs/2026-11-26-custom-code-scene-design.md §5.1). */
export const CODE_SOURCE_MAX = 8000;
export const CODE_PROPS_MAX = 24;
export const CODE_MARKUP_MAX_BYTES = 2 * 1024 * 1024;
export const CODE_CANVAS_MAX_PX = 4096;
export const CodeElement = z
  .strictObject({
    ...base,
    type: z.literal('code'),
    /** svg: `draw()` mengembalikan markup; canvas: `draw()` menggambar ke `api.ctx`. */
    mode: z.enum(['svg', 'canvas']),
    /** BADAN fungsi `(api) => …`, dievaluasi ulang tiap frame di sandbox (tanpa state antar-frame). */
    source: z.string().min(1).max(CODE_SOURCE_MAX),
    /** Parameter yang bisa diedit di inspector; warna boleh token tema (`$accent`). Array bertipe (bukan record) demi structured output. */
    props: z
      .array(z.strictObject({ name: z.string().regex(/^[a-z][a-zA-Z0-9]{0,31}$/, 'Nama props: huruf kecil di depan, huruf/angka, maks 32'), value: z.union([z.number(), z.string().max(200), z.boolean()]) }))
      .max(CODE_PROPS_MAX)
      .optional(),
  })
  .refine((el) => (el.transform.width ?? 0) > 0 && (el.transform.height ?? 0) > 0, { message: 'Elemen code wajib punya transform.width dan transform.height > 0', path: ['transform'] });
export type CodeElementData = z.infer<typeof CodeElement>;

/** Props sebagai objek untuk sandbox; token warna (`$x`) di-resolve ke hex. */
export function codePropsRecord(el: Pick<CodeElementData, 'props'>, resolveColor: (c: string) => string): Record<string, number | string | boolean> {
  const out: Record<string, number | string | boolean> = {};
  for (const p of el.props ?? []) out[p.name] = typeof p.value === 'string' && p.value.startsWith('$') ? resolveColor(p.value) : p.value;
  return out;
}

export const ICON_WEIGHTS = ['thin', 'light', 'regular', 'bold', 'fill', 'duotone'] as const;
export const IconElement = z.strictObject({
  ...base,
  type: z.literal('icon'),
  set: z.enum(['phosphor', 'tabler']),
  /** Nama ikon di set (mis. `rocket`). BUKAN `name`: itu nama layer pada bentuk dasar semua elemen. */
  iconName: z.string().regex(/^[a-z0-9-]{1,60}$/, 'iconName harus huruf kecil, angka, dan -'),
  color: Color.optional(),
  weight: z.enum(ICON_WEIGHTS).optional(),
});

export const LottieElement = z
  .strictObject({
    ...base,
    type: z.literal('lottie'),
    assetId: z.string().min(1).max(120).optional(),
    libraryId: z.string().min(1).max(120).optional(),
    speed: z.number().min(0).max(8).optional(),
    loop: z.boolean().optional(),
    /** Mengganti warna Lottie: `from` = hex asli di animasi, `to` = warna baru. */
    colorMap: z.array(z.strictObject({ from: z.string().regex(/^#[0-9A-Fa-f]{6}$/), to: Color })).max(16).optional(),
  })
  .refine(exactlyOne(['assetId', 'libraryId']), exactlyOneMsg(['assetId', 'libraryId']));

export const ChartElement = z.strictObject({
  ...base,
  type: z.literal('chart'),
  chartType: z.enum(['bar', 'line', 'donut', 'pie', 'counter', 'progress']),
  data: z
    .array(z.strictObject({ label: z.string().max(60), value: z.number().finite(), color: Color.optional() }))
    .min(1)
    .max(24),
  unit: z.string().max(20).optional(),
  showValues: z.boolean().optional(),
  growFrom: z.enum(['start', 'center', 'end']).optional(),
});

export const MATERIALS = ['toon', 'soft-pbr', 'matte', 'glossy', 'wireframe', 'emissive'] as const;
export const Model3DElement = z
  .strictObject({
    ...base,
    type: z.literal('model3d'),
    primitive: z.enum(['cube', 'sphere', 'cylinder', 'cone', 'torus', 'plane', 'text3d']).optional(),
    libraryId: z.string().min(1).max(120).optional(),
    assetId: z.string().min(1).max(120).optional(),
    material: z.enum(MATERIALS),
    position3d: Vec3.optional(),
    rotation3d: Vec3.optional(),
    scale3d: Vec3.optional(),
  })
  .refine(exactlyOne(['primitive', 'libraryId', 'assetId']), exactlyOneMsg(['primitive', 'libraryId', 'assetId']));

export const ParticlesElement = z.strictObject({
  ...base,
  type: z.literal('particles'),
  preset: z.enum(['confetti', 'snow', 'sparkles', 'bubbles', 'stars', 'dust']),
  count: z.number().int().min(1).max(500),
  colors: z.array(Color).min(1).max(8),
});

export const CharacterElement = z.strictObject({
  ...base,
  type: z.literal('character'),
  libraryId: z.string().min(1).max(120),
  pose: z.string().max(60).optional(),
  expression: Expression.optional(),
  lookAt: Vec2.optional(),
  talking: z.boolean().optional(),
});

export const CaptionElement = z.strictObject({
  ...base,
  type: z.literal('caption'),
  trackRef: z.literal('main'),
  style: CaptionStyle,
});

// `code` (sandbox) sengaja BELUM ada di v1: baru di rilis 1.x (docs/03 §3.1), agar AI tidak menghasilkannya.

// ---------- Grup (rekursif) ----------
const GroupShape = z.strictObject({
  ...base,
  type: z.literal('group'),
  layout: z.enum(['free', 'row', 'column', 'grid']).optional(),
  gap: z.number().min(0).max(1000).optional(),
  /** Jeda (frame) antar anak saat masuk. */
  stagger: z.number().int().min(0).max(120).optional(),
});

type FlatElement =
  | z.infer<typeof TextElement>
  | z.infer<typeof IllustrationElement>
  | z.infer<typeof FaceElement>
  | z.infer<typeof OrnamentElement>
  | z.infer<typeof RouteElement>
  | z.infer<typeof ShapeElement>
  | z.infer<typeof ImageElement>
  | z.infer<typeof SvgElement>
  | z.infer<typeof IconElement>
  | z.infer<typeof LottieElement>
  | z.infer<typeof ChartElement>
  | z.infer<typeof Model3DElement>
  | z.infer<typeof ParticlesElement>
  | z.infer<typeof CharacterElement>
  | z.infer<typeof CaptionElement>
  | CodeElementData;

export type GroupElementData = z.infer<typeof GroupShape> & { children: SceneElementData[] };
/** Satu elemen adegan (union terdiskriminasi pada `type`). Diberi nama khusus agar tidak bentrok dengan `Element` DOM. */
export type SceneElementData = FlatElement | GroupElementData;

// Tipe ditulis manual karena skema rekursif tidak bisa diinfer; tes tipe memastikan keduanya sinkron.
const ElementRef: z.ZodType<SceneElementData> = z.lazy(() => SceneElement);

export const GroupElement = GroupShape.extend({ children: z.array(ElementRef).max(40) });

export const SceneElement: z.ZodType<SceneElementData> = z.discriminatedUnion('type', [
  TextElement,
  IllustrationElement,
  FaceElement,
  OrnamentElement,
  RouteElement,
  ShapeElement,
  ImageElement,
  SvgElement,
  IconElement,
  LottieElement,
  ChartElement,
  Model3DElement,
  ParticlesElement,
  CharacterElement,
  CaptionElement,
  CodeElement,
  GroupElement,
]);

/**
 * Varian untuk keluaran LLM: grup hanya boleh berisi elemen non-grup (satu tingkat). Structured output
 * Anthropic tidak mendukung skema rekursif; satu tingkat cukup untuk komposisi yang dibuat AI. Dokumen
 * tersimpan tetap boleh bersarang lebih dalam (diedit pengguna).
 */
const LLMGroup = GroupShape.extend({
  children: z
    .array(
      z.discriminatedUnion('type', [
        TextElement, IllustrationElement, FaceElement, OrnamentElement, RouteElement, ShapeElement, ImageElement,
        SvgElement, IconElement, LottieElement, ChartElement, Model3DElement, ParticlesElement, CharacterElement,
        CaptionElement, CodeElement,
      ]),
    )
    .max(40),
});
export const LLMSceneElement = z.discriminatedUnion('type', [
  TextElement, IllustrationElement, FaceElement, OrnamentElement, RouteElement, ShapeElement, ImageElement,
  SvgElement, IconElement, LottieElement, ChartElement, Model3DElement, ParticlesElement, CharacterElement,
  CaptionElement, CodeElement, LLMGroup,
]);

export const ELEMENT_TYPES = [
  'text', 'illustration', 'face', 'ornament', 'route', 'shape', 'image', 'svg', 'icon', 'lottie',
  'chart', 'group', 'model3d', 'particles', 'character', 'caption', 'code',
] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

export type TransformData = z.infer<typeof Transform>;
export type TextStyleData = z.infer<typeof TextStyle>;
export type CaptionStyleData = z.infer<typeof CaptionStyle>;
export type TextTreatmentName = z.infer<typeof TextTreatment>;
