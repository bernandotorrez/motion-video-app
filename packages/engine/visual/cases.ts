import type { ProjectDocumentData, SceneData, SceneElementData } from '@gerak/scene-spec';
import { buildRecipeScene, DEFAULT_RECIPE_THEME, makeContext, type RecipeId } from '@gerak/themes';

export type VisualDoc = Pick<ProjectDocumentData, 'settings' | 'scenes'>;

export interface VisualCase {
  /** Nama berkas baseline: huruf kecil dan '-' saja. */
  id: string;
  doc: VisualDoc;
  /** Frame global yang dipotret. */
  frame: number;
  /** Lebar keluaran px (default 360, cukup kecil agar baseline ringan). */
  width?: number;
  /** Menimpa tema bawaan harness (mis. membuktikan palet prop mengikuti tema). */
  theme?: typeof THEME;
}

export const THEME = {
  colors: { bg: '#0C2A33', ink: '#F4EBD0', accent: '#FF9A52', accent2: '#4FD1C5', danger: '#FF6B6B', primary: '#FF5E5B', surface: '#FFFFFF', sea: '#2A6F97' },
  fonts: { display: 'Baloo 2', body: 'Plus Jakarta Sans' },
};

type Aspect = '9:16' | '16:9' | '1:1' | '4:5';
const SIZES: Record<Aspect, [number, number]> = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:5': [1080, 1350] };

const doc = (scenes: SceneData[], aspect: Aspect = '9:16'): VisualDoc => ({
  settings: { aspect, width: SIZES[aspect][0], height: SIZES[aspect][1], fps: 30, themeId: 'flat-2d', seed: 42 },
  scenes,
});

const scene = (id: string, extra: Partial<SceneData> = {}): SceneData => ({
  id, storyboardId: 'sb', name: id, recipe: 'quote-kinetic', durationInFrames: 90, durationLocked: false, ambient: [],
  background: { kind: 'solid', color: '$bg' }, elements: [], ...extra,
});

// Titik polygon memakai koordinat lokal elemen (0..width/height), bukan -1..1.
const box = (id: string, type: 'rect' | 'circle' | 'star' | 'polygon' | 'blob' | 'arrow', x: number, y: number, fill: string, size = 150): SceneElementData => ({
  id, type: 'shape', shape: type, name: id, from: 0, transform: { x, y, width: size, height: size },
  ...(type === 'arrow' ? { stroke: fill, strokeWidth: 12 } : { fill }),
  ...(type === 'polygon' ? { points: [[size / 2, 0], [size, size], [0, size]] as [number, number][] } : {}),
}) as SceneElementData;

const headline = (id: string, text: string, extra: Partial<SceneElementData> = {}, y = 0): SceneElementData => ({
  id, type: 'text', name: id, from: 0, text, transform: { x: 0, y, width: 800 }, maxWidth: 800,
  style: { font: '$display', size: 120, weight: 800, color: '$ink', align: 'center', highlightColor: '$accent' }, ...extra,
}) as SceneElementData;

const shapesScene = (id = 's') => scene(id, {
  elements: [
    box('a', 'rect', -250, -350, '$accent'), box('b', 'circle', 0, -350, '$accent2'), box('c', 'star', 250, -350, '#FFD166'),
    box('d', 'polygon', -250, -100, '#EF476F'), box('e', 'blob', 0, -100, '#06D6A0'), box('f', 'arrow', 250, -100, '#118AB2'),
    headline('t', 'Bentuk **dasar** dan ==sorotan==', {}, 300),
  ],
});

const chartScene = (chartType: 'bar' | 'line' | 'donut' | 'pie' | 'counter' | 'progress', data: { label: string; value: number }[], extra: Record<string, unknown> = {}) =>
  scene('c', {
    elements: [{ id: 'ch', type: 'chart', name: 'grafik', from: 0, transform: { x: 0, y: 0, width: 800, height: 700 }, chartType, data, showValues: true, ...extra } as SceneElementData],
  });

const SALES = [{ label: 'Q1', value: 30 }, { label: 'Q2', value: 55 }, { label: 'Q3', value: 42 }, { label: 'Q4', value: 80 }];

const transition = (type: 'crossfade' | 'slide' | 'wipe' | 'zoom' | 'circle-reveal') =>
  doc([
    scene('out', { background: { kind: 'solid', color: '#0C2A33' }, elements: [headline('o', 'Adegan A')] }),
    scene('in', {
      background: { kind: 'gradient', stops: [{ color: '#FF9A52', pos: 0 }, { color: '#C0392B', pos: 1 }], angle: 160 },
      elements: [headline('i', 'Adegan B', { style: { font: '$display', size: 120, weight: 800, color: '#FFFFFF', align: 'center' } })],
      transitionIn: { type, duration: 30, direction: 'left' },
    }),
  ]);

const swatch = (id: string, depth: number, x: number, y: number, fill: string, size = 170): SceneElementData =>
  ({ id, type: 'shape', shape: 'rect', name: id, from: 0, depth, transform: { x, y, width: size, height: size }, fill }) as SceneElementData;

const depthRow = (fill: string, y = 0): SceneElementData[] => [0.1, 0.3, 0.5, 0.7, 0.9].map((d, i) => swatch(`d${i}`, d, -340 + i * 170, y, fill, 150));

const THEME_GREEN = { ...THEME, colors: { ...THEME.colors, primary: '#3BB273', accent: '#4FD1C5' } };

const shipElement = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({
    id: 'ship', type: 'illustration', name: 'Kapal', from: 0, depth: 0.35, transform: { x: 0, y: 40, width: 760 }, source: { libraryId: 'test/ship' },
    partMotion: [{ part: 'part-sail-front', preset: 'sway', amplitude: 6, speed: 0.5 }, { part: 'part-flag', preset: 'wave', amplitude: 14, speed: 1.1, phase: 0.3 }],
    ...extra,
  }) as SceneElementData;
const shipScene = (extra: Partial<SceneData> = {}, ship: Record<string, unknown> = {}) =>
  scene('s', { background: { kind: 'solid', color: '$bg' }, elements: [shipElement(ship)], ...extra });

const FACE_EXPRESSIONS = ['happy', 'excited', 'curious', 'surprised', 'wink', 'worried', 'cool'] as const;
const faceGrid = (): SceneElementData[] =>
  FACE_EXPRESSIONS.flatMap((expression, i) => {
    const x = -330 + (i % 4) * 220;
    const y = i < 4 ? -170 : 120;
    return [
      { id: `b${i}`, type: 'shape', shape: 'circle', name: `bulan ${i}`, from: 0, transform: { x, y, width: 190, height: 190 }, fill: '#FFD166' },
      { id: `f${i}`, type: 'face', name: `wajah ${i}`, from: 0, attachTo: `b${i}`, anchor: [0.5, 0.52], expression, transform: { x: 0, y: 0, width: 130 } },
    ] as SceneElementData[];
  });

const journey = (extra: Record<string, unknown> = {}, ship: Record<string, unknown> = {}): SceneElementData[] => [
  { id: 'rute', type: 'route', name: 'rute', from: 0, transform: { x: 0, y: 0 }, points: [[-380, 260], [-170, -160], [90, 120], [380, -240]], style: 'dashed', strokeWidth: 9, color: '$accent', ...extra },
  { id: 'kapal', type: 'illustration', name: 'kapal', from: 0, transform: { x: 0, y: 0, width: 150 }, source: { libraryId: 'test/ship' }, ...ship },
] as SceneElementData[];

/**
 * Demo `/dev/ambient` (AC T-144): 6 preset per gambar, masing-masing di selnya sendiri (memakai `region`) di atas
 * latar kontras. Sel = 3 kolom × 2 baris pada kanvas 1:1 (1000 unit).
 */
const ambientGrid = (presets: string[], bgs: string[] = []): { ambient: unknown[]; elements: SceneElementData[] } => {
  const cell = { w: 320, h: 460 };
  const ambient: unknown[] = [];
  const elements: SceneElementData[] = [];
  presets.forEach((preset, i) => {
    const x = -340 + (i % 3) * 340;
    const y = i < 3 ? -250 : 250;
    elements.push({ id: `bg${i}`, type: 'shape', shape: 'rect', name: `latar ${i}`, from: 0, depth: 0.99, transform: { x, y, width: cell.w, height: cell.h - 20 }, fill: bgs[i] ?? '#16384A' } as SceneElementData);
    ambient.push({ preset, intensity: 0.9, depth: 0.5 + 0.0, region: { x, y, width: cell.w, height: cell.h - 20 } });
  });
  return { ambient, elements };
};
const ambientCase = (id: string, presets: string[], frame: number, bgs?: string[]): VisualCase => {
  const g = ambientGrid(presets, bgs);
  // depth ambient 0,5 (≤ 0,5): digambar di depan latar sel; kamera diam sehingga parallax tidak mengganggu.
  return { id, doc: doc([scene('s', { background: { kind: 'solid', color: '#0A1A22' }, ambient: g.ambient as never, elements: g.elements })], '1:1'), frame };
};

const TREATMENTS = ['gold-metal', 'ink-serif', 'chunky-sticker', 'poster-shadow', 'neon-tube', 'clean-bold', 'handwritten', 'label-tag'] as const;
/** Latar tiap treatment dipilih agar efeknya terbaca (emas di malam, tinta di perkamen, stiker di langit cerah, …). */
const TREATMENT_BG: Record<(typeof TREATMENTS)[number], { bg: string; ink: string }> = {
  'gold-metal': { bg: '#0B1433', ink: '#F4EBD0' }, 'ink-serif': { bg: '#E9D9B4', ink: '#2B1D12' }, 'chunky-sticker': { bg: '#8FD0F0', ink: '#FF5E5B' },
  'poster-shadow': { bg: '#FFD166', ink: '#FFFFFF' }, 'neon-tube': { bg: '#140A24', ink: '#FF2BD6' }, 'clean-bold': { bg: '#0C2A33', ink: '#FFFFFF' },
  handwritten: { bg: '#F7F3E8', ink: '#2B2350' }, 'label-tag': { bg: '#16384A', ink: '#F4EBD0' },
};
const treatmentScene = (t: (typeof TREATMENTS)[number], aspect: Aspect): VisualDoc => {
  const { bg, ink } = TREATMENT_BG[t];
  const wide = aspect === '16:9';
  return doc([scene('s', {
    background: { kind: 'solid', color: bg },
    elements: [{
      id: 'judul', type: 'text', name: 'judul', from: 0, treatment: t, text: 'Kerajaan yang namanya ==HILANG==', maxWidth: wide ? 1300 : 820,
      transform: { x: 0, y: 0, width: wide ? 1300 : 820 }, style: { font: '$display', size: wide ? 120 : 130, weight: 700, color: ink, align: 'center', highlightColor: '$accent' },
      emphasisStyle: { scale: 1.6, treatment: t === 'label-tag' ? 'chunky-sticker' : t },
      enter: { preset: 'fade', duration: 6 },
    } as SceneElementData],
  })], aspect);
};

/** Komposisi dasar untuk membandingkan look: langit senja, matahari terang (bloom), kapal, teks. */
const lookBase = (look?: Record<string, unknown>): VisualDoc =>
  doc([scene('s', {
    background: { kind: 'gradient', stops: [{ color: '#27386B', pos: 0 }, { color: '#B9627A', pos: 0.65 }, { color: '#F2A65A', pos: 1 }], angle: 180 },
    ...(look ? { look: look as never } : {}),
    elements: [
      { id: 'matahari', type: 'shape', shape: 'circle', name: 'matahari', from: 0, depth: 0.9, transform: { x: -120, y: 120, width: 220, height: 220 }, fill: '#FFF3C4' },
      { id: 'laut', type: 'shape', shape: 'rect', name: 'laut', from: 0, depth: 0.5, transform: { x: 0, y: 330, width: 1100, height: 300 }, fill: '#1E3A5F' },
      { id: 'kapal', type: 'illustration', name: 'kapal', from: 0, depth: 0.3, transform: { x: 100, y: 190, width: 420 }, source: { libraryId: 'test/ship' } },
      { id: 'judul', type: 'text', name: 'judul', from: 0, text: 'Pelabuhan ==Senja==', transform: { x: 0, y: -330, width: 820 }, maxWidth: 820, style: { font: '$display', size: 110, weight: 700, color: '#FFFFFF', align: 'center', highlightColor: '$accent' } },
    ] as SceneElementData[],
  })], '1:1');

/** Galeri 12 recipe (T-147): adegan dari `buildRecipeScene` di 9:16 dan 16:9, setelah semua elemen masuk. */
const RECIPE_THEME = { ...THEME, colors: { ...THEME.colors, ...DEFAULT_RECIPE_THEME.colors } };
const p = (id: string) => ({ libraryId: `test/${id}` });
const RECIPE_SAMPLES: Record<RecipeId, unknown> = {
  'hero-landscape-title': { title: 'Kerajaan yang namanya ==HILANG==', subtitle: 'Sebuah kisah dari lautan', hero: p('kapal'), farLayer: p('gunung'), ornament: p('frame') },
  'object-spotlight': { title: 'Kapal ==Jong== Nusantara', hero: p('kapal'), callouts: ['Dua layar anyaman', 'Lambung kayu jati', 'Muat 500 ton'] },
  'big-number': { value: 1250000, unit: 'orang', context: 'Penduduk kota ini ==tumbuh== dua kali lipat', hero: p('kota') },
  'map-journey': { title: 'Jalur ==Rempah== dunia', map: p('frame'), route: [[0.1, 0.8], [0.35, 0.45], [0.6, 0.6], [0.9, 0.2]], traveler: p('kapal') },
  'versus-compare': { title: 'Siang ==melawan== malam', left: { label: 'Siang hari', hero: p('matahari') }, right: { label: 'Malam hari', hero: p('bulan') } },
  'timeline-strip': { title: 'Sejarah ==Singkat== kota', points: [1, 2, 3, 4, 5].map((i) => ({ year: `${1000 + i * 100}`, label: `Peristiwa ke-${i}`, hero: p(`t${i}`) })) },
  'character-explain': { character: p('bulan'), bubble: 'Kenapa bulan ==mengikuti== kita?', expression: 'curious', prop: p('bintang') },
  'inscription-reveal': { text: 'Barang siapa ==menanam== kebaikan, ia menuai kebahagiaan', seal: p('cap'), texture: 'parchment' },
  'cutaway-diagram': { title: 'Lapisan ==Bumi==', object: p('bumi'), labels: [{ text: 'Kerak' }, { text: 'Mantel' }, { text: 'Inti luar' }, { text: 'Inti dalam' }] },
  'list-cards': { title: 'Tiga cara ==hemat== air', items: [{ title: 'Matikan keran', hero: p('keran') }, { title: 'Tampung hujan', hero: p('hujan') }, { title: 'Daur ulang', hero: p('daur') }] },
  'quote-kinetic': { quote: 'Masa depan milik mereka yang ==percaya== pada mimpinya', attribution: 'Eleanor Roosevelt' },
  'outro-cta': { cta: 'Ayo ==mulai== sekarang!', hero: p('roket'), logo: p('logo') },
};
const recipeCase = (recipe: RecipeId, aspect: '9:16' | '16:9'): VisualCase => {
  const ctx = makeContext({ aspect, durationInFrames: 150 });
  const sc = buildRecipeScene(recipe, RECIPE_SAMPLES[recipe] as never, ctx, { id: 's', storyboardId: 'sb', name: recipe });
  return { id: `recipe-${recipe}-${aspect === '9:16' ? '9x16' : '16x9'}`, doc: doc([sc], aspect), frame: 110, theme: RECIPE_THEME };
};

/** Awal adegan kedua = frame 90; transisi 30 frame → frame 105 = tepat di tengah. */
export const CASES: VisualCase[] = [
  { id: 'shapes-markup', doc: doc([shapesScene()]), frame: 60 },
  { id: 'aspect-16x9', doc: doc([shapesScene()], '16:9'), frame: 60 },
  { id: 'aspect-1x1', doc: doc([shapesScene()], '1:1'), frame: 60 },
  { id: 'aspect-4x5', doc: doc([shapesScene()], '4:5'), frame: 60 },
  {
    id: 'enter-slide-mid',
    doc: doc([scene('s', { elements: [headline('t', 'Meluncur masuk', { enter: { preset: 'slide', duration: 30, easing: 'easeOutCubic', params: { direction: 'left', distance: 400 } } })] })]),
    frame: 15,
  },
  {
    id: 'enter-pop-mid',
    doc: doc([scene('s', { elements: [box('p', 'star', 0, 0, '#FFD166', 400)].map((e) => ({ ...e, enter: { preset: 'pop', duration: 24, easing: 'easeOutBack' } }) as SceneElementData) })]),
    frame: 10,
  },
  {
    id: 'text-word-split',
    doc: doc([scene('s', { elements: [headline('t', 'Satu kata satu waktu', { split: 'word', enter: { preset: 'word-by-word', duration: 40 } })] })]),
    frame: 22,
  },
  { id: 'bg-gradient', doc: doc([scene('s', { background: { kind: 'gradient', stops: [{ color: '#0B1433', pos: 0 }, { color: '#3A3F7A', pos: 1 }], angle: 180 } })]), frame: 0 },
  { id: 'bg-pattern-dots', doc: doc([scene('s', { background: { kind: 'pattern', pattern: 'dots', color: '#4FD1C5', bg: '#0C2A33', scale: 1 } })]), frame: 0 },
  { id: 'bg-texture-paper', doc: doc([scene('s', { background: { kind: 'texture', texture: 'paper' } })]), frame: 0 },
  {
    id: 'particles-confetti',
    doc: doc([scene('s', { elements: [{ id: 'p', type: 'particles', name: 'konfeti', from: 0, transform: { x: 0, y: 0, width: 1000, height: 1000 }, preset: 'confetti', count: 60, colors: ['#FF9A52', '#4FD1C5', '#FFD166'] } as SceneElementData] })]),
    frame: 40,
  },
  { id: 'chart-bar', doc: doc([chartScene('bar', SALES)]), frame: 60 },
  { id: 'chart-donut', doc: doc([chartScene('donut', SALES)]), frame: 60 },
  { id: 'chart-line', doc: doc([chartScene('line', SALES)]), frame: 60 },
  { id: 'chart-counter', doc: doc([chartScene('counter', [{ label: 'Pengguna', value: 1250000 }], { unit: ' orang' })]), frame: 60 },
  {
    id: 'camera-kenburns',
    doc: doc([scene('s', { elements: shapesScene().elements, camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 90, x: 80, y: -60, zoom: 1.4 }] } })]),
    frame: 89,
  },
  {
    // AC T-140: push-in menggeser layer depth 0,9 jauh lebih sedikit daripada depth 0,1 (kolom = depth 0,1 / 0,5 / 0,9).
    id: 'depth-parallax-pushin',
    doc: doc([scene('s', {
      background: { kind: 'pattern', pattern: 'grid', color: '#1E4A55', bg: '#0C2A33', scale: 1 },
      camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 89, x: 120, y: 0, zoom: 1.4 }] },
      elements: [swatch('dekat', 0.1, -200, -250, '#FF9A52'), swatch('tengah', 0.5, -200, 0, '#FFD166'), swatch('jauh', 0.9, -200, 250, '#4FD1C5')],
    })], '1:1'),
    frame: 89,
  },
  {
    // AC T-140: warna layer jauh memudar ke warna kabut (kiri depth 0,1 → kanan depth 0,9).
    id: 'depth-fog',
    doc: doc([scene('s', { background: { kind: 'solid', color: '#2A3570' }, atmosphere: { color: '#2A3570', strength: 0.9 }, elements: depthRow('#FF9A52') })], '1:1'),
    frame: 10,
  },
  {
    id: 'depth-dof',
    doc: doc([scene('s', { background: { kind: 'solid', color: '$bg' }, look: { depthOfField: { focusDepth: 0.1, strength: 1 } }, elements: depthRow('#FFD166') })], '1:1'),
    frame: 10,
  },
  { id: 'illustration-ship-f0', doc: doc([shipScene()], '1:1'), frame: 0 },
  { id: 'illustration-ship-f21', doc: doc([shipScene()], '1:1'), frame: 21 },
  { id: 'illustration-ship-palette-green', doc: doc([shipScene()], '1:1'), frame: 21, theme: THEME_GREEN },
  {
    id: 'illustration-ship-rimlight',
    doc: doc([shipScene({ lighting: { preset: 'golden-hour', direction: 300 } }, { rimLight: true, partMotion: [] })], '1:1'),
    frame: 5,
  },
  { id: 'illustration-ship-drawon', doc: doc([shipScene({}, { drawOn: true, partMotion: [], enter: { preset: 'fade', duration: 40 } })], '1:1'), frame: 14 },
  { id: 'face-expressions', doc: doc([scene('s', { elements: faceGrid() })], '1:1'), frame: 6 },
  {
    // AC T-142: wajah menempel dan ikut bergerak (di sini: bulan meluncur masuk sambil membesar dan berputar).
    id: 'face-attached-mid-motion',
    doc: doc([scene('s', {
      elements: [
        { id: 'bulan', type: 'shape', shape: 'circle', name: 'bulan', from: 0, transform: { x: 40, y: 0, width: 520, height: 520 }, fill: '#FFD166', enter: { preset: 'slide', duration: 40, easing: 'easeOutCubic', params: { direction: 'left', distance: 400 } }, keyframes: { rotation: [{ frame: 0, value: -25 }, { frame: 40, value: 15 }] } },
        { id: 'wajah', type: 'face', name: 'wajah', from: 0, attachTo: 'bulan', anchor: [0.62, 0.55], expression: 'excited', talking: true, transform: { x: 0, y: 0, width: 300 }, accessory: 'hat' },
      ] as SceneElementData[],
    })], '1:1'),
    frame: 14,
  },
  { id: 'route-dashed-traveler', doc: doc([scene('s', { elements: journey({ progress: 0.62, traveler: 'kapal' }) })], '1:1'), frame: 5 },
  { id: 'route-dotted-animated', doc: doc([scene('s', { elements: journey({ style: 'dotted', keyframes: { drawProgress: [{ frame: 0, value: 0 }, { frame: 80, value: 1 }] } }, {}) })], '1:1'), frame: 40 },
  {
    id: 'ornament-frame-drawon',
    doc: doc([scene('s', { elements: [
      { id: 'bingkai', type: 'ornament', name: 'bingkai', from: 0, transform: { x: 0, y: 0, width: 760 }, libraryId: 'test/frame', color: '$accent', drawOn: true, enter: { preset: 'fade', duration: 50 } },
    ] as SceneElementData[] })], '1:1'),
    frame: 22,
  },
  ambientCase('ambient-water-sky', ['waves-layered', 'water-shimmer', 'clouds-drift', 'god-rays', 'birds', 'light-flicker'], 70, ['#3A86B0', '#1E5A7A', '#6FB6E8', '#223A5E', '#8FD0F0', '#C46A1A']),
  ambientCase('ambient-particles-a', ['particles-dust', 'particles-embers', 'particles-ash', 'particles-snow', 'particles-fireflies', 'particles-stars'], 70, ['#2B3A4A', '#241A1A', '#3A3A44', '#27475E', '#0F2A1E', '#0A1030']),
  ambientCase('ambient-particles-b', ['particles-petals', 'particles-bubbles', 'particles-rain'], 70, ['#5A3A56', '#1A4A6A', '#2A3440']),
  {
    id: 'ambient-birds-over-sea',
    doc: doc([scene('s', {
      background: { kind: 'gradient', stops: [{ color: '#8FD0F0', pos: 0 }, { color: '#E8F6FF', pos: 1 }], angle: 180 },
      ambient: [{ preset: 'birds', intensity: 1 }, { preset: 'clouds-drift', intensity: 0.6 }, { preset: 'waves-layered', intensity: 0.9 }] as never,
      elements: [],
    })], '1:1'),
    frame: 60,
  },
  ...TREATMENTS.flatMap((t): VisualCase[] => [
    // frame 60: gold-metal sudah lewat jendela shimmer? (masuk 6 + 8 → sapuan frame 14..50); 40 = di tengah sapuan.
    { id: `text-${t}-9x16`, doc: treatmentScene(t, '9:16'), frame: 40 },
    { id: `text-${t}-16x9`, doc: treatmentScene(t, '16:9'), frame: 40 },
  ]),
  { id: 'look-none', doc: lookBase(), frame: 24 },
  { id: 'look-grain', doc: lookBase({ grain: { amount: 0.9, size: 1.1, animated: true } }), frame: 24 },
  { id: 'look-vignette', doc: lookBase({ vignette: { strength: 0.8, softness: 0.6 } }), frame: 24 },
  { id: 'look-grade-teal-orange', doc: lookBase({ colorGrade: { lift: [-0.02, 0.01, 0.05], gamma: [1.05, 1, 0.92], gain: [1.12, 1, 0.9], saturation: 1.25 } }), frame: 24 },
  { id: 'look-bloom', doc: lookBase({ bloom: { threshold: 0.7, intensity: 1.4 } }), frame: 24 },
  { id: 'look-lightleak', doc: lookBase({ lightLeak: { position: [380, -400], color: '#FF8A3D', intensity: 0.75 } }), frame: 24 },
  { id: 'look-dust', doc: lookBase({ dustScratches: { density: 0.9 } }), frame: 24 },
  { id: 'look-chromatic', doc: lookBase({ chromatic: { amount: 0.8 } }), frame: 24 },
  { id: 'look-texture-paper', doc: lookBase({ texture: { kind: 'paper', opacity: 0.6 } }), frame: 24 },
  { id: 'look-texture-parchment', doc: lookBase({ texture: { kind: 'parchment', opacity: 0.65 } }), frame: 24 },
  { id: 'look-texture-canvas', doc: lookBase({ texture: { kind: 'canvas', opacity: 0.6 } }), frame: 24 },
  { id: 'look-texture-concrete', doc: lookBase({ texture: { kind: 'concrete', opacity: 0.6 } }), frame: 24 },
  {
    // Look sinematik lengkap (grain + vignette + grade + bloom + light leak + debu) — "terlihat identik di preview & render".
    id: 'look-cinematic',
    doc: lookBase({
      grain: { amount: 0.55, size: 1.1, animated: true }, vignette: { strength: 0.65, softness: 0.7 },
      colorGrade: { lift: [-0.02, 0.01, 0.05], gamma: [1.05, 1, 0.92], gain: [1.1, 1, 0.92], saturation: 1.15 },
      bloom: { threshold: 0.72, intensity: 1 }, lightLeak: { position: [380, -400], color: '#FF8A3D', intensity: 0.5 }, dustScratches: { density: 0.4 },
    }),
    frame: 24,
  },
  ...(Object.keys(RECIPE_SAMPLES) as RecipeId[]).flatMap((r): VisualCase[] => [recipeCase(r, '9:16'), recipeCase(r, '16:9')]),
  { id: 'transition-crossfade-mid', doc: transition('crossfade'), frame: 105 },
  { id: 'transition-slide-mid', doc: transition('slide'), frame: 105 },
  { id: 'transition-wipe-mid', doc: transition('wipe'), frame: 105 },
  { id: 'transition-circle-mid', doc: transition('circle-reveal'), frame: 105 },
];
