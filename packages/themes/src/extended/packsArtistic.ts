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
  texture: { kind: 'parchment', opacity: 0.3 },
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
    body: [
      '<defs>' +
        '<linearGradient id="rn-deck" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--p-surface)"/><stop offset="100%" stop-color="var(--p-bg)"/></linearGradient>' +
        '<linearGradient id="rn-band" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="var(--p-accent)"/></linearGradient>' +
      '</defs>',
      part(
        'deck',
        '<rect x="22" y="44" width="156" height="112" rx="14" fill="url(#rn-deck)" stroke="var(--p-accent)" stroke-width="3.5"/>' +
        '<rect x="34" y="56" width="132" height="58" rx="8" fill="var(--p-bg2)" stroke="var(--p-primary)" stroke-width="2"/>' +
        '<rect x="34" y="56" width="132" height="14" rx="4" fill="url(#rn-band)"/>' +
        '<polygon points="54,156 146,156 134,126 66,126" fill="var(--p-primary)" stroke="var(--p-accent)" stroke-width="2"/>' +
        '<circle cx="72" cy="142" r="4" fill="var(--p-ink)"/><circle cx="128" cy="142" r="4" fill="var(--p-ink)"/>',
      ),
      part(
        'reels',
        '<circle cx="72" cy="92" r="15" fill="var(--p-bg)" stroke="var(--p-accent2)" stroke-width="3.5"/><circle cx="72" cy="92" r="6" fill="var(--p-accent)"/><circle cx="128" cy="92" r="15" fill="var(--p-bg)" stroke="var(--p-accent2)" stroke-width="3.5"/><circle cx="128" cy="92" r="6" fill="var(--p-accent)"/>',
      ),
    ].join(''),
  }),
];

const NEON_KITS = [
  makeKit('retro-neon', {
    id: 'neon/synth-grid',
    desc: 'Cakrawala matahari terbenam synthwave berlapis paralaks di atas grid perspektif neon.',
    idTags: ['synthwave', 'grid', 'cakrawala'],
    enTags: ['synthwave', 'grid', 'horizon'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob'), pSpec('far', [0.5, 0.8], 'sway'), pSpec('near', [0.5, 0.9], 'bob')],
    body: [
      '<defs>' +
        '<linearGradient id="rn-sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-accent2)"/><stop offset="55%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="var(--p-bg2)"/></linearGradient>' +
        '<radialGradient id="rn-neb" cx="50%" cy="46%" r="52%"><stop offset="0%" stop-color="var(--p-primary)" stop-opacity="0.48"/><stop offset="100%" stop-color="var(--p-bg)" stop-opacity="0"/></radialGradient>' +
      '</defs>',
      part(
        'sky',
        '<rect x="0" y="0" width="360" height="240" fill="url(#rn-neb)"/>' +
        '<circle cx="180" cy="112" r="54" fill="url(#rn-sun)"/>' +
        '<path d="M124 124 H236 M124 136 H236 M128 148 H232" stroke="var(--p-bg)" stroke-width="4.5"/>',
        '0.5,0.5',
      ),
      part(
        'far',
        '<polygon points="0,162 56,118 112,152 162,128 214,158 278,108 360,162" fill="var(--p-surface)" stroke="var(--p-primary)" stroke-width="2"/>',
        '0.5,0.8',
      ),
      part(
        'near',
        '<rect x="0" y="162" width="360" height="78" fill="var(--p-bg)" opacity="0.9"/>' +
        '<path d="M0 162 H360 M0 176 H360 M0 194 H360 M0 218 H360" stroke="var(--p-accent)" stroke-width="1.6" opacity="0.65"/>' +
        '<path d="M180 162 L180 240 M150 162 L80 240 M210 162 L280 240 M120 162 L-20 240 M240 162 L380 240" stroke="var(--p-accent)" stroke-width="1.4" opacity="0.52"/>',
        '0.5,0.9',
      ),
    ].join(''),
  }),
];

const PAPER_PROPS = [
  makeProp('paper-history', {
    id: 'paper/wax-seal-scroll',
    desc: 'Gulungan naskah sejarah dengan segel lilin merah tua, pita, dan tepi potongan kertas taktil.',
    idTags: ['naskah', 'sejarah', 'segel', 'kertas', 'kolase'],
    enTags: ['scroll', 'history', 'seal', 'parchment', 'collage'],
    parts: [pSpec('scroll', [0.5, 0.5], 'bob'), pSpec('seal', [0.7, 0.7], 'sway')],
    body: [
      '<defs><linearGradient id="ph-scr" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--p-surface)"/><stop offset="100%" stop-color="var(--p-bg2)"/></linearGradient></defs>',
      part(
        'scroll',
        '<rect x="38" y="28" width="124" height="144" rx="12" fill="#FFFFFF" opacity="0.72"/>' +
        '<rect x="44" y="34" width="112" height="132" rx="8" fill="url(#ph-scr)" stroke="var(--p-ink)" stroke-width="2.5"/>' +
        '<rect x="38" y="26" width="124" height="14" rx="7" fill="var(--p-accent)" stroke="var(--p-ink)" stroke-width="2"/>' +
        '<line x1="62" y1="68" x2="138" y2="68" stroke="var(--p-primary)" stroke-width="3.2"/><line x1="62" y1="90" x2="130" y2="90" stroke="var(--p-ink)" stroke-opacity="0.42" stroke-width="2.5"/><line x1="62" y1="108" x2="118" y2="108" stroke="var(--p-ink)" stroke-opacity="0.35" stroke-width="2.5"/>',
      ),
      part(
        'seal',
        '<polygon points="118,144 128,176 138,144" fill="var(--p-primary)" opacity="0.85"/>' +
        '<circle cx="128" cy="134" r="20" fill="var(--p-primary)" stroke="var(--p-outline)" stroke-width="2.5"/>' +
        '<circle cx="128" cy="134" r="13" fill="none" stroke="var(--p-surface)" stroke-width="1.6" opacity="0.75"/>' +
        '<polygon points="128,124 131,131 138,131 132,135 134,142 128,138 122,142 124,135 118,131 125,131" fill="var(--p-surface)"/>',
      ),
    ].join(''),
  }),
  makeProp('paper-history', {
    id: 'paper/cutout-compass',
    desc: 'Kompas karton potongan kertas (die-cut) dengan pin kuningan tengah untuk gaya kolase.',
    idTags: ['kompas', 'kolase', 'kertas', 'peta', 'cutout'],
    enTags: ['compass', 'collage', 'paper', 'map', 'cutout'],
    parts: [pSpec('ring', [0.5, 0.5], 'bob'), pSpec('needle', [0.5, 0.5], 'spin')],
    body: [
      part('ring', '<circle cx="100" cy="100" r="76" fill="#FFFFFF" opacity="0.88"/><circle cx="100" cy="100" r="68" fill="var(--p-bg2)" stroke="var(--p-ink)" stroke-width="3"/><circle cx="100" cy="100" r="54" fill="var(--p-surface)" stroke="var(--p-accent)" stroke-width="2" stroke-dasharray="5 5"/>', '0.5,0.5'),
      part('needle', '<polygon points="100,40 112,100 100,92 88,100" fill="var(--p-primary)" stroke="var(--p-ink)" stroke-width="2"/><polygon points="100,160 112,100 100,108 88,100" fill="var(--p-accent2)" stroke="var(--p-ink)" stroke-width="2"/><circle cx="100" cy="100" r="8" fill="var(--p-accent)" stroke="var(--p-ink)" stroke-width="2"/>', '0.5,0.5'),
    ].join(''),
  }),
];

const PAPER_KITS = [
  makeKit('paper-history', {
    id: 'paper/kraft-collage',
    desc: 'Panggung kolase kertas kraft berlapis paralaks dengan tepi sobekan putih dan garis arsip.',
    idTags: ['kolase', 'kertas', 'kraft', 'perkamen', 'arsip', 'kit'],
    enTags: ['collage', 'paper', 'kraft', 'parchment', 'archive', 'kit'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob'), pSpec('far', [0.5, 0.82], 'sway'), pSpec('near', [0.5, 0.9], 'bob')],
    body: [
      '<defs><radialGradient id="ph-bg" cx="50%" cy="35%" r="60%"><stop offset="0%" stop-color="var(--p-surface)"/><stop offset="100%" stop-color="var(--p-bg2)"/></radialGradient></defs>',
      part('sky', '<rect x="0" y="0" width="360" height="240" fill="url(#ph-bg)"/><circle cx="290" cy="54" r="34" fill="none" stroke="var(--p-accent)" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.45"/><line x1="20" y1="36" x2="340" y2="36" stroke="var(--p-ink)" stroke-width="1" opacity="0.16"/>', '0.5,0.5'),
      part('far', '<path d="M0 162 L44 134 L96 152 L162 126 L228 148 L296 128 L360 156 L360 240 L0 240 Z" fill="var(--p-bg2)" stroke="#FFFFFF" stroke-width="4"/>', '0.5,0.82'),
      part('near', '<path d="M0 192 Q90 172 180 194 T360 186 L360 240 L0 240 Z" fill="var(--p-accent2)" opacity="0.88" stroke="#FFFFFF" stroke-width="4"/><path d="M0 202 Q90 182 180 204 T360 196" fill="none" stroke="var(--p-surface)" stroke-width="1.5" stroke-dasharray="6 5" opacity="0.55"/>', '0.5,0.9'),
    ].join(''),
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
  styleGuide: '# Style Guide — Paper History & Cutout Collage\n- Nuansa perkamen `#F4EAD5`, tinta sepia `#2F2217`, stempel merah `#9E3223`, pinggiran potongan kertas putih (die-cut) tipis, pin kuningan di titik pivot, dan garis callout pointer merah.',
  fewShotScenes: [
    { ...buildRecipeScene('hero-landscape-title', { title: 'Catatan ==Arsip== Nusantara', subtitle: 'Manuskrip Dari Abad Lampau', hero: { libraryId: 'paper/wax-seal-scroll' }, ornament: { libraryId: 'paper/archive-stamp' } }, pCtx, { id: 'ph-g1', storyboardId: 'sb-ph-1', name: 'Sampul Perkamen' }), sceneKit: { kitId: 'paper/kraft-collage' } },
    buildRecipeScene('timeline-strip', { title: 'Kronik ==Sejarah== Klasik', points: [{ year: '1350', label: 'Naskah', hero: { libraryId: 'paper/wax-seal-scroll' } }, { year: '1420', label: 'Pelayaran', hero: { libraryId: 'paper/cutout-compass' } }, { year: '1510', label: 'Arsip', hero: { libraryId: 'paper/wax-seal-scroll' } }] }, pCtx, { id: 'ph-g2', storyboardId: 'sb-ph-2', name: 'Linimasa Arsip' }),
    buildRecipeScene('inscription-reveal', { text: 'Kutipan ==Prasasti== Bhinneka Tunggal Ika', seal: { libraryId: 'paper/wax-seal-scroll' }, texture: 'parchment' }, pCtx, { id: 'ph-g3', storyboardId: 'sb-ph-3', name: 'Ungkap Inskripsi' }),
  ],
  library: {
    props: PAPER_PROPS,
    kits: PAPER_KITS,
    ornaments: PAPER_ORNAMENTS,
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [],
  },
};
