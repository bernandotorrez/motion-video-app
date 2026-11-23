import type { SceneData } from '@gerak/scene-spec';
import { buildRecipeScene } from '../recipes/index';
import { makeContext, type RecipeTheme } from '../recipes/kit';
import { makeKit, makeOrnament, makeProp, part, pSpec } from '../_svg/svgHelpers';
import type { ThemeDefinition } from '../types';

const NEON_LOOK: ThemeDefinition['look'] = {
  vignette: { strength: 0.35, softness: 0.5 },
  grain: { amount: 0.06, size: 1.8, animated: true },
  chromatic: { amount: 0.45 },
  bloom: { threshold: 0.7, intensity: 0.35 },
};

const PAPER_LOOK: ThemeDefinition['look'] = {
  vignette: { strength: 0.28, softness: 0.58 },
  grain: { amount: 0.08, size: 2.0, animated: false },
};

const neonRecipe: RecipeTheme = {
  colors: {
    bg: '#170B2B',
    bg2: '#2C124D',
    surface: '#220E3B',
    ink: '#FFF5FC',
    primary: '#FF4DCA',
    accent: '#36F9F6',
    accent2: '#FFE66D',
  },
  motion: { stagger: 4, enterFrames: 18, easing: 'easeOutExpo' },
  treatments: { headline: 'neon-tube', body: 'clean-bold', emphasis: 'label-tag' },
  look: NEON_LOOK,
};

const paperRecipe: RecipeTheme = {
  colors: {
    bg: '#F4EAD5',
    bg2: '#E4D3B0',
    surface: '#FBF5E8',
    ink: '#2F2217',
    primary: '#9E3223',
    accent: '#B8872B',
    accent2: '#4A6B5C',
  },
  motion: { stagger: 5, enterFrames: 24, easing: 'easeOutQuart' },
  treatments: { headline: 'ink-serif', body: 'clean-bold', emphasis: 'label-tag' },
  look: PAPER_LOOK,
};

const NEON_PROPS = [
  makeProp('retro-neon', {
    id: 'neon/arcade-cassette',
    desc: 'Kaset retro berpendar neon magenta dan cyan sintetik.',
    idTags: ['kaset', 'retro', 'musik', 'neon'],
    enTags: ['cassette', 'retro', 'synthwave', 'neon'],
    parts: [pSpec('deck', [0.5, 0.5], 'bob'), pSpec('reels', [0.5, 0.5], 'spin')],
    body: `${part('deck', '<rect x="26" y="48" width="148" height="104" rx="12" fill="var(--p-surface)" stroke="var(--p-accent)" stroke-width="4"/><polygon points="56,152 144,152 134,126 66,126" fill="var(--p-primary)"/>')}${part('reels', '<circle cx="72" cy="94" r="14" fill="var(--p-bg)" stroke="var(--p-accent2)" stroke-width="4"/><circle cx="128" cy="94" r="14" fill="var(--p-bg)" stroke="var(--p-accent2)" stroke-width="4"/>')}`,
  }),
];

const NEON_KITS = [
  makeKit('retro-neon', {
    id: 'neon/synth-grid',
    desc: 'Cakrawala matahari terbenam synthwave di atas grid perspektif neon.',
    idTags: ['synthwave', 'grid', 'cakrawala'],
    enTags: ['synthwave', 'grid', 'horizon'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob')],
    body: part('sky', '<rect x="0" y="0" width="360" height="240" fill="var(--p-bg)"/><circle cx="180" cy="116" r="56" fill="var(--p-primary)"/><path d="M0 165 H360 M0 190 H360 M0 218 H360" stroke="var(--p-accent)" stroke-width="2" stroke-opacity="0.65"/>'),
  }),
];

const PAPER_PROPS = [
  makeProp('paper-history', {
    id: 'paper/wax-seal-scroll',
    desc: 'Gulungan naskah sejarah dengan segel lilin merah tua dan benang kuningan.',
    idTags: ['naskah', 'sejarah', 'segel', 'kertas'],
    enTags: ['scroll', 'history', 'seal', 'parchment'],
    parts: [pSpec('scroll', [0.5, 0.5], 'bob'), pSpec('seal', [0.7, 0.7], 'sway')],
    body: `${part('scroll', '<rect x="44" y="34" width="112" height="132" rx="10" fill="var(--p-surface)" stroke="var(--p-ink)" stroke-width="3"/><line x1="64" y1="68" x2="136" y2="68" stroke="var(--p-accent)" stroke-width="3"/><line x1="64" y1="92" x2="128" y2="92" stroke="var(--p-ink)" stroke-opacity="0.4" stroke-width="2.5"/>')}${part('seal', '<circle cx="126" cy="134" r="20" fill="var(--p-primary)" stroke="var(--p-outline)" stroke-width="2.5"/>')}`,
  }),
];

const PAPER_ORNAMENTS = [
  makeOrnament('paper-history', {
    id: 'paper/archive-stamp',
    desc: 'Cap arsip sudut bermotif bingkai antik.',
    idTags: ['arsip', 'bingkai'],
    enTags: ['archive', 'border'],
    body: part('ornament', '<rect x="24" y="24" width="192" height="112" fill="none" stroke="var(--p-accent)" stroke-width="3" stroke-dasharray="8 6"/>'),
  }),
];

const nCtx = makeContext({ aspect: '9:16', durationInFrames: 120, theme: neonRecipe });
const pCtx = makeContext({ aspect: '9:16', durationInFrames: 120, theme: paperRecipe });

function makeSafeGlitchScene(id: string, name: string, titleText: string): SceneData {
  const base = buildRecipeScene(
    'hero-landscape-title',
    { title: titleText, subtitle: 'Estetika Synthwave 80-an', hero: { libraryId: 'neon/arcade-cassette' } },
    nCtx,
    { id, storyboardId: `sb-${id}`, name },
  );
  // Pastikan efek glitch aman anti-kedipan WCAG 2.3.1 (frequency <= 3 Hz, di sini 2 Hz).
  return {
    ...base,
    sceneKit: { kitId: 'neon/synth-grid' },
    transitionIn: { type: 'glitch', duration: 12 },
    elements: base.elements.map((el, i) =>
      i === 1
        ? { ...el, enter: { preset: 'glitch', duration: 15, easing: 'easeOutExpo', params: { frequency: 2, amount: 14 } } }
        : el,
    ),
    ambient: [{ preset: 'particles-stars', intensity: 0.45 }, { preset: 'bob', intensity: 0.35 }],
  };
}

export const retroNeonTheme: ThemeDefinition = {
  id: 'retro-neon',
  name: { id: 'Retro Neon Synthwave', en: 'Retro Neon' },
  description: {
    id: 'Gaya synthwave tahun 80-an berpendar magenta & cyan di atas ungu malam dengan transisi glitch aman anti-kedip.',
    en: '80s synthwave glow in magenta & cyan over midnight violet with flicker-safe glitch motion.',
  },
  category: 'artistic',
  tokens: {
    palette: {
      bg: '#170B2B',
      bg2: '#2C124D',
      surface: '#220E3B',
      ink: '#FFF5FC',
      primary: '#FF4DCA',
      accent: '#36F9F6',
      accent2: '#FFE66D',
      outline: '#0B0416',
    },
    fonts: { display: '"Plus Jakarta Sans", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
    radius: 10,
    strokeWidth: 3,
  },
  motion: {
    description: 'Laser scan wipes and flicker-safe <=3Hz glitch accents',
    easings: ['easeOutExpo', 'easeInOutQuad'],
    enterFrames: 18,
    exitFrames: 12,
    stagger: 4,
    transitions: ['glitch', 'wipe', 'zoom'],
  },
  captionPreset: 'karaoke',
  musicMoods: ['synthwave-80s', 'retro-drive'],
  defaultVoiceStyle: 'antusias bergaya penyiar radio retro modern',
  requires3d: false,
  look: NEON_LOOK,
  textTreatments: { headline: 'neon-tube', body: 'clean-bold', emphasis: 'label-tag' },
  recipes: ['hero-landscape-title', 'quote-kinetic', 'object-spotlight', 'big-number', 'outro-cta'],
  directorNotes: 'Retro synthwave violet + neon magenta/cyan glow. Keep all `glitch`/`shake` frequencies <= 3 Hz (recommended 2 Hz) to pass WCAG 2.3.1.',
  visualVocabulary: ['synth horizon', 'neon wireframe', 'magenta cyan glow', 'retro cassette'],
  do: ['Batasi frekuensi efek glitch <= 3 Hz (contoh: 2 Hz)', 'Pertahankan latar ungu gelap agar pendar neon kontras'],
  dont: ['Dilarang melebihi 3 kedipan per detik pada glitch atau opacity keyframes'],
  styleGuide: '# Style Guide — Retro Neon\n- Efek `glitch` wajib berfrekuensi `<= 3 Hz` (disarankan `2 Hz`) agar lolos linter anti-kedip.',
  fewShotScenes: [
    makeSafeGlitchScene('rn-g1', 'Gelombang Neon', 'Kembali Ke ==Era== Analog'),
    makeSafeGlitchScene('rn-g2', 'Kaset Sintetik', 'Suara ==Synth== Tanpa Batas'),
    makeSafeGlitchScene('rn-g3', 'Cakrawala Laser', 'Menembus ==Malam== Neon'),
  ],
  library: {
    props: NEON_PROPS,
    kits: NEON_KITS,
    ornaments: [],
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [],
  },
};

export const paperHistoryTheme: ThemeDefinition = {
  id: 'paper-history',
  name: { id: 'Arsip Kertas Sejarah', en: 'Paper History' },
  description: {
    id: 'Estetika arsip kertas perkamen hangat, tinta sepia tua, dan stempel merah tua untuk dokumenter sejarah.',
    en: 'Tactile parchment archive aesthetics with warm sepia ink and crimson wax stamps for historical stories.',
  },
  category: 'artistic',
  tokens: {
    palette: {
      bg: '#F4EAD5',
      bg2: '#E4D3B0',
      surface: '#FBF5E8',
      ink: '#2F2217',
      primary: '#9E3223',
      accent: '#B8872B',
      accent2: '#4A6B5C',
      outline: '#2F2217',
    },
    fonts: { display: '"Cinzel", Georgia, serif', body: '"Plus Jakarta Sans", sans-serif' },
    radius: 6,
    strokeWidth: 2.5,
  },
  motion: {
    description: 'Measured page turns, ink-bleed transitions, and paper cutout drift',
    easings: ['easeOutQuart', 'easeInOutSine'],
    enterFrames: 24,
    exitFrames: 16,
    stagger: 5,
    transitions: ['page-turn', 'ink-bleed', 'crossfade'],
  },
  captionPreset: 'clean',
  musicMoods: ['acoustic-history', 'strings-warm'],
  defaultVoiceStyle: 'bertutur hangat seperti kurator museum',
  requires3d: false,
  look: PAPER_LOOK,
  textTreatments: { headline: 'ink-serif', body: 'clean-bold', emphasis: 'label-tag' },
  recipes: ['inscription-reveal', 'timeline-strip', 'hero-landscape-title', 'map-journey', 'outro-cta'],
  directorNotes: 'Archival paper grain with deep sepia ink (#2F2217), crimson stamps (#9E3223), and brass gold borders.',
  visualVocabulary: ['parchment scroll', 'wax seal', 'sepia ink', 'page turn'],
  do: ['Pakai transisi `page-turn` atau `ink-bleed` antar bab sejarah'],
  dont: ['Jangan memakai glow neon sintetis pada tema perkamen klasik'],
  styleGuide: '# Style Guide — Paper History\n- Nuansa perkamen `#F4EAD5`, tinta sepia `#2F2217`, stempel merah `#9E3223`.',
  fewShotScenes: [
    buildRecipeScene('hero-landscape-title', { title: 'Catatan ==Arsip== Nusantara', subtitle: 'Manuskrip Dari Abad Lampau', hero: { libraryId: 'paper/wax-seal-scroll' }, ornament: { libraryId: 'paper/archive-stamp' } }, pCtx, { id: 'ph-g1', storyboardId: 'sb-ph-1', name: 'Sampul Perkamen' }),
    buildRecipeScene('timeline-strip', { title: 'Kronik ==Sejarah== Klasik', points: [{ year: '1350', label: 'Naskah', hero: { libraryId: 'paper/wax-seal-scroll' } }, { year: '1420', label: 'Pelayaran', hero: { libraryId: 'paper/wax-seal-scroll' } }, { year: '1510', label: 'Arsip', hero: { libraryId: 'paper/wax-seal-scroll' } }] }, pCtx, { id: 'ph-g2', storyboardId: 'sb-ph-2', name: 'Linimasa Arsip' }),
    buildRecipeScene('inscription-reveal', { text: 'Kutipan ==Prasasti== Bhinneka Tunggal Ika', seal: { libraryId: 'paper/wax-seal-scroll' }, texture: 'parchment' }, pCtx, { id: 'ph-g3', storyboardId: 'sb-ph-3', name: 'Ungkap Inskripsi' }),
  ],
  library: {
    props: PAPER_PROPS,
    kits: [],
    ornaments: PAPER_ORNAMENTS,
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [],
  },
};
