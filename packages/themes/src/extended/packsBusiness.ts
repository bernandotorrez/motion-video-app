import type { SceneData } from '@gerak/scene-spec';
import { buildRecipeScene } from '../recipes/index';
import { makeContext, type RecipeTheme } from '../recipes/kit';
import { makeKit, makeOrnament, makeProp, part, pSpec } from '../_svg/svgHelpers';
import type { ThemeDefinition } from '../types';

/** Palet Okabe-Ito aman untuk penyandang deuteranopia, protanopia, dan tritanopia. */
export const OKABE_ITO_DATA_PALETTE = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00'] as const;

const CLEAN_LOOK: ThemeDefinition['look'] = {
  vignette: { strength: 0.08, softness: 0.7 },
};

const PAPER_WHITEBOARD_LOOK: ThemeDefinition['look'] = {
  vignette: { strength: 0.1, softness: 0.65 },
  grain: { amount: 0.035, size: 1.4, animated: false },
  texture: { kind: 'paper', opacity: 0.14 },
};

const infoRecipe: RecipeTheme = {
  colors: {
    bg: '#F7F9FC',
    bg2: '#E6ECF5',
    surface: '#FFFFFF',
    ink: '#1B2538',
    primary: OKABE_ITO_DATA_PALETTE[0],
    accent: OKABE_ITO_DATA_PALETTE[1],
    accent2: OKABE_ITO_DATA_PALETTE[2],
  },
  motion: { stagger: 4, enterFrames: 18, easing: 'easeOutCubic' },
  treatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  look: CLEAN_LOOK,
};

const corpRecipe: RecipeTheme = {
  colors: {
    bg: '#F4F6FA',
    bg2: '#E3E8F2',
    surface: '#FFFFFF',
    ink: '#1A2438',
    primary: '#1F539A',
    accent: '#E57A25',
    accent2: '#2B8C7E',
  },
  motion: { stagger: 4, enterFrames: 18, easing: 'easeOutCubic' },
  treatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  look: CLEAN_LOOK,
};

const wbRecipe: RecipeTheme = {
  colors: {
    bg: '#FCFBF7',
    bg2: '#F0EDE2',
    surface: '#FFFFFF',
    ink: '#1F242B',
    primary: '#D1493B',
    accent: '#F2A922',
    accent2: '#2E7D6B',
  },
  motion: { stagger: 5, enterFrames: 24, easing: 'easeOutCubic' },
  treatments: { headline: 'handwritten', body: 'clean-bold', emphasis: 'label-tag' },
  look: PAPER_WHITEBOARD_LOOK,
};

const INFO_PROPS = [
  makeProp('infographic', {
    id: 'info/data-frame',
    desc: 'Bingkai kartu metrik data bersudut bersih dengan aksen Okabe-Ito.',
    idTags: ['kartu', 'data', 'metrik'],
    enTags: ['card', 'data', 'metrics'],
    parts: [pSpec('card', [0.5, 0.5], 'bob')],
    body: part('card', '<rect x="18" y="34" width="164" height="132" rx="14" fill="var(--p-surface)" stroke="var(--p-primary)" stroke-width="4"/><rect x="34" y="110" width="26" height="40" rx="4" fill="#0072B2"/><rect x="74" y="84" width="26" height="66" rx="4" fill="#E69F00"/><rect x="114" y="64" width="26" height="86" rx="4" fill="#009E73"/>'),
  }),
];

const CORP_PROPS = [
  makeProp('corporate', {
    id: 'corp/growth-pillar',
    desc: 'Pilar grafik pertumbuhan bisnis bersih dan profesional.',
    idTags: ['bisnis', 'pertumbuhan', 'grafik'],
    enTags: ['business', 'growth', 'chart'],
    parts: [pSpec('pillar', [0.5, 0.85], 'bob')],
    body: part('pillar', '<rect x="36" y="112" width="32" height="58" rx="4" fill="var(--p-bg2)"/><rect x="84" y="80" width="32" height="90" rx="4" fill="var(--p-primary)"/><rect x="132" y="42" width="32" height="128" rx="4" fill="var(--p-accent)"/>'),
  }),
];

const WB_PROPS = [
  makeProp('whiteboard', {
    id: 'wb/sketch-bulb',
    desc: 'Sketsa bohlam ide dengan garis spidol papan tulis untuk animasi draw-on.',
    idTags: ['sketsa', 'ide', 'papan tulis'],
    enTags: ['sketch', 'idea', 'whiteboard'],
    parts: [pSpec('bulb', [0.5, 0.6], 'wiggle' as never)],
    body: '<g id="part-bulb" data-pivot="0.5,0.6"><path d="M100 30c-30 0-50 22-50 48 0 18 11 32 22 44l6 18h44l6-18c11-12 22-26 22-44 0-26-20-48-50-48Z" fill="none" stroke="var(--p-ink)" stroke-width="5"/><path d="M84 156h32M88 170h24" fill="none" stroke="var(--p-primary)" stroke-width="5"/></g>',
  }),
  makeProp('whiteboard', {
    id: 'wb/marker-hand',
    desc: 'Ilustrasi tangan menggenggam spidol papan tulis mengikuti lintasan gambar.',
    idTags: ['tangan', 'spidol', 'whiteboard'],
    enTags: ['hand', 'marker', 'whiteboard'],
    parts: [pSpec('hand', [0.2, 0.2], 'wave')],
    body: part('hand', '<path d="M22 24 L62 66 L50 76 L14 32 Z" fill="var(--p-primary)" stroke="var(--p-ink)" stroke-width="3"/><ellipse cx="92" cy="96" rx="42" ry="26" fill="var(--p-surface)" stroke="var(--p-ink)" stroke-width="3"/>'),
  }),
];

const INFO_KITS = [
  makeKit('infographic', {
    id: 'info/grid-bg',
    desc: 'Latar grid titik halus untuk infografis statistik.',
    idTags: ['grid', 'infografis'],
    enTags: ['grid', 'infographic'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob')],
    body: part('sky', '<rect x="0" y="0" width="360" height="240" fill="var(--p-bg)"/><line x1="20" y1="60" x2="340" y2="60" stroke="var(--p-bg2)" stroke-width="2"/><line x1="20" y1="120" x2="340" y2="120" stroke="var(--p-bg2)" stroke-width="2"/><line x1="20" y1="180" x2="340" y2="180" stroke="var(--p-bg2)" stroke-width="2"/>'),
  }),
];

const iCtx = makeContext({ aspect: '9:16', durationInFrames: 120, theme: infoRecipe });
const cCtx = makeContext({ aspect: '9:16', durationInFrames: 120, theme: corpRecipe });
const wCtx = makeContext({ aspect: '9:16', durationInFrames: 120, theme: wbRecipe });

export const infographicTheme: ThemeDefinition = {
  id: 'infographic',
  name: { id: 'Infografis Data', en: 'Infographic' },
  description: {
    id: 'Visualisasi data, angka besar, dan perbandingan dengan palet Okabe-Ito yang ramah buta warna.',
    en: 'Editorial data storytelling and charts using the colorblind-safe Okabe-Ito palette.',
  },
  category: 'data',
  tokens: {
    palette: {
      bg: '#F7F9FC',
      bg2: '#E6ECF5',
      surface: '#FFFFFF',
      ink: '#1B2538',
      primary: OKABE_ITO_DATA_PALETTE[0],
      accent: OKABE_ITO_DATA_PALETTE[1],
      accent2: OKABE_ITO_DATA_PALETTE[2],
      series3: OKABE_ITO_DATA_PALETTE[3],
      series4: OKABE_ITO_DATA_PALETTE[4],
      series5: OKABE_ITO_DATA_PALETTE[5],
      outline: '#1B2538',
    },
    fonts: { display: '"Plus Jakarta Sans", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
    radius: 12,
    strokeWidth: 2,
  },
  motion: {
    description: 'Crisp analytical data reveals and bar count-ups',
    easings: ['easeOutCubic', 'easeOutQuart', 'easeInOutQuad'],
    enterFrames: 18,
    exitFrames: 12,
    stagger: 4,
    transitions: ['crossfade', 'slide', 'wipe'],
  },
  captionPreset: 'clean',
  musicMoods: ['analytical-minimal', 'corporate-light'],
  defaultVoiceStyle: 'jurnalis data tenang dan lugas',
  requires3d: false,
  look: CLEAN_LOOK,
  textTreatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  recipes: ['big-number', 'versus-compare', 'list-cards', 'timeline-strip', 'outro-cta'],
  directorNotes: 'Use Okabe-Ito colorblind-safe palette (#0072B2, #E69F00, #009E73, #CC79A7) on airy #F7F9FC cards.',
  visualVocabulary: ['bar chart', 'big number', 'timeline strip', 'comparison cards'],
  do: ['Gunakan seri warna Okabe-Ito dan label angka eksplisit', 'Pastikan kontras teks biru tua >= 7:1 di atas putih'],
  dont: ['Jangan membedakan seri grafik hanya dengan merah vs hijau standar'],
  styleGuide: '# Style Guide — Infographic\n- Gunakan palet Okabe-Ito aman buta warna (`#0072B2`, `#E69F00`, `#009E73`, `#CC79A7`).',
  fewShotScenes: [
    buildRecipeScene('big-number', { value: 78, unit: '%', context: 'Pertumbuhan ==Energi== Bersih', hero: { libraryId: 'info/data-frame' } }, iCtx, { id: 'info-g1', storyboardId: 'sb-info-1', name: 'Angka Utama' }),
    buildRecipeScene('list-cards', { title: 'Tiga ==Metrik== Kunci', items: [{ title: 'Efisiensi 42%', hero: { libraryId: 'info/data-frame' } }, { title: 'Biaya Turun 31%', hero: { libraryId: 'info/data-frame' } }, { title: 'Adopsi 88%', hero: { libraryId: 'info/data-frame' } }] }, iCtx, { id: 'info-g2', storyboardId: 'sb-info-2', name: 'Daftar Metrik' }),
    buildRecipeScene('versus-compare', { title: 'Perbandingan ==Tahunan==', left: { label: '2024', hero: { libraryId: 'info/data-frame' } }, right: { label: '2026', hero: { libraryId: 'info/data-frame' } } }, iCtx, { id: 'info-g3', storyboardId: 'sb-info-3', name: 'Banding Data' }),
  ],
  library: {
    props: INFO_PROPS,
    kits: INFO_KITS,
    ornaments: [],
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [],
  },
};

export const corporateTheme: ThemeDefinition = {
  id: 'corporate',
  name: { id: 'Korporat Profesional', en: 'Corporate' },
  description: {
    id: 'Presentasi bisnis eksekutif, profil perusahaan, dan laporan kuartalan bernuansa biru navy & aksen jingga hangat.',
    en: 'Executive business presentations and quarterly reports in crisp navy blue and warm amber.',
  },
  category: 'business',
  tokens: {
    palette: {
      bg: '#F4F6FA',
      bg2: '#E3E8F2',
      surface: '#FFFFFF',
      ink: '#1A2438',
      primary: '#1F539A',
      accent: '#E57A25',
      accent2: '#2B8C7E',
      outline: '#1A2438',
    },
    fonts: { display: '"Plus Jakarta Sans", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
    radius: 10,
    strokeWidth: 2,
  },
  motion: {
    description: 'Confident, measured Cubic entrances with clean card choreography',
    easings: ['easeOutCubic', 'easeInOutQuad'],
    enterFrames: 18,
    exitFrames: 12,
    stagger: 4,
    transitions: ['crossfade', 'slide'],
  },
  captionPreset: 'boxed',
  musicMoods: ['corporate-uplift', 'ambient-focus'],
  defaultVoiceStyle: 'profesional percaya diri dan ringkas',
  requires3d: false,
  look: CLEAN_LOOK,
  textTreatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  recipes: ['hero-landscape-title', 'list-cards', 'timeline-strip', 'versus-compare', 'outro-cta'],
  directorNotes: 'Structured corporate deck pacing on clean #F4F6FA slate canvas with decisive navy headings and amber highlights.',
  visualVocabulary: ['executive deck', 'KPI pillars', 'milestone strip', 'clean borders'],
  do: ['Pertahankan margin lebar dan hierarki angka-judul yang tegas'],
  dont: ['Jangan memakai animasi bergetar/glitch yang tidak sesuai nada profesional'],
  styleGuide: '# Style Guide — Corporate\n- Bersih, simetris, palet biru korporat `#1F539A` & jingga `#E57A25`.',
  fewShotScenes: [
    buildRecipeScene('hero-landscape-title', { title: 'Laporan ==Kuartal== Q4', subtitle: 'Ringkasan Kinerja & Strategi', hero: { libraryId: 'corp/growth-pillar' } }, cCtx, { id: 'corp-g1', storyboardId: 'sb-corp-1', name: 'Pembuka Laporan' }),
    buildRecipeScene('timeline-strip', { title: 'Peta Jalan ==Produk==', points: [{ year: 'Q1', label: 'Riset', hero: { libraryId: 'corp/growth-pillar' } }, { year: 'Q2', label: 'Beta', hero: { libraryId: 'corp/growth-pillar' } }, { year: 'Q3', label: 'Rilis', hero: { libraryId: 'corp/growth-pillar' } }] }, cCtx, { id: 'corp-g2', storyboardId: 'sb-corp-2', name: 'Roadmap Kuartalan' }),
    buildRecipeScene('outro-cta', { cta: 'Mari ==Berkolaborasi== Sekarang', hero: { libraryId: 'corp/growth-pillar' } }, cCtx, { id: 'corp-g3', storyboardId: 'sb-corp-3', name: 'Ajakan Bisnis' }),
  ],
  library: {
    props: CORP_PROPS,
    kits: [],
    ornaments: [],
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [],
  },
};

function makeWhiteboardDrawScene(id: string, name: string, headlineText: string, subtitleText: string): SceneData {
  const base = buildRecipeScene(
    'object-spotlight',
    { title: headlineText, hero: { libraryId: 'wb/sketch-bulb' }, callouts: [subtitleText] },
    wCtx,
    { id, storyboardId: `sb-${id}`, name },
  );
  return {
    ...base,
    elements: [
      ...base.elements,
      {
        id: `${id}-hand`,
        type: 'illustration',
        name: 'Tangan Spidol',
        from: 4,
        depth: 0.25,
        source: { libraryId: 'wb/marker-hand' },
        transform: { x: 640, y: 1020, width: 200, height: 220, rotation: -12 },
        enter: { preset: 'draw-on', duration: 30, easing: 'easeOutCubic' },
        emphasis: [{ preset: 'float', duration: 90, params: { amount: 18 } }],
      },
    ],
    ambient: [{ preset: 'particles-dust', intensity: 0.18 }, { preset: 'bob', intensity: 0.22 }],
  };
}

export const whiteboardTheme: ThemeDefinition = {
  id: 'whiteboard',
  name: { id: 'Papan Tulis (Whiteboard)', en: 'Whiteboard Sketch' },
  description: {
    id: 'Animasi gambar spidol bertahap (draw-on) di atas kertas papan tulis krem dengan aksen tangan ilustratif.',
    en: 'Hand-drawn marker sketches with draw-on path reveals on warm whiteboard paper.',
  },
  category: '2d',
  tokens: {
    palette: {
      bg: '#FCFBF7',
      bg2: '#F0EDE2',
      surface: '#FFFFFF',
      ink: '#1F242B',
      primary: '#D1493B',
      accent: '#F2A922',
      accent2: '#2E7D6B',
      outline: '#1F242B',
    },
    fonts: { display: '"Kalam", "Plus Jakarta Sans", cursive', body: '"Plus Jakarta Sans", sans-serif' },
    radius: 8,
    strokeWidth: 4,
  },
  motion: {
    description: 'Sequential marker draw-on reveals paired with floating hand guide',
    easings: ['easeOutCubic', 'easeInOutQuad'],
    enterFrames: 24,
    exitFrames: 12,
    stagger: 5,
    transitions: ['crossfade', 'wipe'],
  },
  captionPreset: 'clean',
  musicMoods: ['acoustic-bright', 'light-study'],
  defaultVoiceStyle: 'pengajar antusias yang menjelaskan langkah demi langkah',
  requires3d: false,
  look: PAPER_WHITEBOARD_LOOK,
  textTreatments: { headline: 'handwritten', body: 'clean-bold', emphasis: 'label-tag' },
  recipes: ['object-spotlight', 'list-cards', 'cutaway-diagram', 'timeline-strip', 'outro-cta'],
  directorNotes: 'Whiteboard sketch pacing: reveal lines via `draw-on` preset and animate `wb/marker-hand` guiding the sketch.',
  visualVocabulary: ['marker sketch', 'draw-on stroke', 'whiteboard paper', 'guiding hand'],
  do: ['Pakai preset masuk `draw-on` untuk sketsa garis SVG', 'Padukan prop spidol & tangan (`wb/marker-hand`)'],
  dont: ['Jangan memakai latar gelap atau efek neon pada gaya papan tulis'],
  styleGuide: '# Style Guide — Whiteboard\n- Garis luar tebal 4 unit berujung membulat; animasikan elemen SVG dengan `draw-on` + tangan `wb/marker-hand`.',
  fewShotScenes: [
    makeWhiteboardDrawScene('wb-g1', 'Sketsa Konsep Inti', 'Bagaimana Cara ==Kerjanya==?', 'Langkah 1: Gambar Alur Utama'),
    makeWhiteboardDrawScene('wb-g2', 'Peta Pemecahan Masalah', 'Tiga ==Solusi== Cepat', 'Garis spidol merah menyorot poin inti'),
    makeWhiteboardDrawScene('wb-g3', 'Rangkuman Papan Tulis', 'Kesimpulan ==Praktis== Hari Ini', 'Siap langsung dipraktikkan'),
  ],
  library: {
    props: WB_PROPS,
    kits: [],
    ornaments: [
      makeOrnament('whiteboard', {
        id: 'wb/underline-swoosh',
        desc: 'Garis bawah goresan spidol ekspresif.',
        idTags: ['garis', 'spidol'],
        enTags: ['underline', 'marker'],
        body: part('ornament', '<path d="M16 90 Q120 62 224 88" fill="none" stroke="var(--p-primary)" stroke-width="6"/>'),
      }),
    ],
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [],
  },
};
