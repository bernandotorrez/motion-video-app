import type { SceneData } from '@gerak/scene-spec';
import { buildRecipeScene } from '../recipes/index';
import { makeContext, type RecipeTheme } from '../recipes/kit';
import { ALPHA_ASSET_AUTHOR, ALPHA_ASSET_LICENSE, makeKit, makeOrnament, makeProp, part, pSpec } from '../_svg/svgHelpers';
import type { ThemeDefinition } from '../types';

const FLAT_LOOK: ThemeDefinition['look'] = {
  vignette: { strength: 0.14, softness: 0.65 },
  grain: { amount: 0.03, size: 1.5, animated: false },
};

const KINETIC_LOOK: ThemeDefinition['look'] = {
  vignette: { strength: 0.22, softness: 0.55 },
  grain: { amount: 0.04, size: 1.6, animated: true },
};

const flatRecipe: RecipeTheme = {
  colors: {
    bg: '#0E1F2F',
    bg2: '#1B344D',
    surface: '#162A3E',
    ink: '#F7F4EC',
    primary: '#FF6B5B',
    accent: '#FFD166',
    accent2: '#4ECDC4',
  },
  motion: { stagger: 4, enterFrames: 20, easing: 'easeOutBack' },
  treatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  look: FLAT_LOOK,
};

const kineticRecipe: RecipeTheme = {
  colors: {
    bg: '#0E0E12',
    bg2: '#1C1C24',
    surface: '#17171E',
    ink: '#FAFAFA',
    primary: '#00F5D4',
    accent: '#FFBE0B',
    accent2: '#8338EC',
  },
  motion: { stagger: 3, enterFrames: 16, easing: 'easeOutExpo' },
  treatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  look: KINETIC_LOOK,
};

const FLAT_PROPS = [
  makeProp('flat-2d', {
    id: 'flat/megaphone',
    desc: 'Megafon vektor datar modern berwarna koral dan kuning hangat.',
    idTags: ['megafon', 'pengumuman', 'vektor'],
    enTags: ['megaphone', 'announcement', 'vector'],
    parts: [pSpec('horn', [0.3, 0.5], 'bob'), pSpec('wave', [0.8, 0.5], 'flap')],
    body: [
      '<defs><linearGradient id="fl-meg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="var(--p-accent)"/></linearGradient></defs>',
      part(
        'horn',
        '<polygon points="44,82 142,40 142,160 44,118" fill="url(#fl-meg)"/>' +
        '<polygon points="44,104 142,118 142,160 44,118" fill="var(--p-outline)" opacity="0.22"/>' +
        '<rect x="28" y="84" width="24" height="32" rx="8" fill="var(--p-accent)"/>' +
        '<rect x="52" y="114" width="18" height="38" rx="6" fill="var(--p-accent2)"/>' +
        '<ellipse cx="142" cy="100" rx="8" ry="60" fill="var(--p-ink)" opacity="0.88"/>',
      ),
      part('wave', '<path d="M158 76 Q174 100 158 124" fill="none" stroke="var(--p-accent)" stroke-width="6"/><path d="M172 62 Q192 100 172 138" fill="none" stroke="var(--p-accent2)" stroke-width="4.5" opacity="0.8"/>'),
    ].join(''),
  }),
  makeProp('flat-2d', {
    id: 'flat/rocket-vector',
    desc: 'Roket vektor 2D datar dengan sirip toska dan nyala api kuning.',
    idTags: ['roket', 'peluncuran', 'vektor'],
    enTags: ['rocket', 'launch', 'vector'],
    parts: [pSpec('body', [0.5, 0.5], 'bob'), pSpec('flame', [0.5, 0.85], 'flicker')],
    body: [
      '<defs><linearGradient id="fl-rkt" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--p-ink)"/><stop offset="100%" stop-color="var(--p-bg2)"/></linearGradient></defs>',
      part('flame', '<path d="M84 146 Q100 192 116 146 Z" fill="var(--p-accent)"/><path d="M92 146 Q100 172 108 146 Z" fill="var(--p-ink)"/>'),
      part(
        'body',
        '<polygon points="74,116 44,150 76,146" fill="var(--p-primary)"/><polygon points="126,116 156,150 124,146" fill="var(--p-primary)"/>' +
        '<path d="M100 20 C134 54 138 112 124 146 H76 C62 112 66 54 100 20 Z" fill="url(#fl-rkt)"/>' +
        '<path d="M100 20 C120 44 128 84 124 146 H100 Z" fill="var(--p-outline)" opacity="0.16"/>' +
        '<circle cx="100" cy="84" r="19" fill="var(--p-accent2)" stroke="var(--p-surface)" stroke-width="4"/>' +
        '<circle cx="94" cy="78" r="5" fill="var(--p-ink)" opacity="0.65"/>',
      ),
    ].join(''),
  }),
  makeProp('flat-2d', {
    id: 'flat/compass-badge',
    desc: 'Lencana kompas geometris untuk peta perjalanan 2D.',
    idTags: ['kompas', 'peta', 'arah'],
    enTags: ['compass', 'map', 'direction'],
    parts: [pSpec('dial', [0.5, 0.5], 'spin')],
    body: part('dial', '<circle cx="100" cy="100" r="70" fill="var(--p-surface)" stroke="var(--p-accent2)" stroke-width="6"/><circle cx="100" cy="100" r="54" fill="none" stroke="var(--p-ink)" stroke-width="2" stroke-dasharray="4 8" opacity="0.45"/><polygon points="100,40 116,100 100,92 84,100" fill="var(--p-primary)"/><polygon points="100,160 116,100 100,108 84,100" fill="var(--p-accent2)"/><circle cx="100" cy="100" r="10" fill="var(--p-accent)"/>'),
  }),
];

const FLAT_KITS = [
  makeKit('flat-2d', {
    id: 'flat/geometric-horizon',
    desc: 'Latar bukit geometris datar berlapis paralaks 2D.',
    idTags: ['bukit', 'geometris', 'latar'],
    enTags: ['hills', 'geometric', 'backdrop'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob'), pSpec('far', [0.5, 0.78], 'sway'), pSpec('near', [0.5, 0.88], 'bob')],
    body: [
      '<defs><radialGradient id="fl-sun" cx="78%" cy="22%" r="42%"><stop offset="0%" stop-color="var(--p-accent)" stop-opacity="0.45"/><stop offset="100%" stop-color="var(--p-bg)" stop-opacity="0"/></radialGradient></defs>',
      part('sky', '<rect x="0" y="0" width="360" height="240" fill="url(#fl-sun)"/><circle cx="284" cy="54" r="28" fill="var(--p-accent)" opacity="0.9"/><circle cx="72" cy="44" r="3" fill="var(--p-ink)" opacity="0.5"/><circle cx="176" cy="30" r="2.5" fill="var(--p-accent2)" opacity="0.6"/>', '0.5,0.5'),
      part('far', '<path d="M0 172 Q90 116 180 162 T360 150 V240 H0 Z" fill="var(--p-bg2)"/>', '0.5,0.78'),
      part('near', '<path d="M0 202 Q130 166 250 202 T360 188 V240 H0 Z" fill="var(--p-surface)"/><path d="M0 202 Q130 166 250 202 T360 188" fill="none" stroke="var(--p-accent2)" stroke-width="2" opacity="0.45"/>', '0.5,0.88'),
    ].join(''),
  }),
];

const KINETIC_ORNAMENTS = [
  makeOrnament('kinetic-type', {
    id: 'kinetic/chevron-burst',
    desc: 'Aksen chevron geometris kontras tinggi untuk transisi tipografi kinetik.',
    idTags: ['chevron', 'kinetik', 'teks'],
    enTags: ['chevron', 'kinetic', 'typography'],
    body: part('ornament', '<polyline points="36,36 76,80 36,124" fill="none" stroke="var(--p-primary)" stroke-width="10"/><polyline points="100,36 140,80 100,124" fill="none" stroke="var(--p-accent)" stroke-width="10"/><rect x="164" y="66" width="44" height="28" fill="var(--p-accent2)"/>'),
  }),
];

const fCtx = makeContext({ aspect: '9:16', durationInFrames: 120, theme: flatRecipe });
const kCtx = makeContext({ aspect: '9:16', durationInFrames: 120, theme: kineticRecipe });

function withKitAndOrnament(scene: SceneData, kitId?: string): SceneData {
  return {
    ...scene,
    ...(kitId ? { sceneKit: { kitId } } : {}),
    ambient: scene.ambient.length >= 2 ? scene.ambient : [{ preset: 'particles-dust', intensity: 0.35 }, { preset: 'bob', intensity: 0.35 }],
    transitionIn: { type: 'slide', duration: 12, direction: 'left' },
  };
}

export const flat2dTheme: ThemeDefinition = {
  id: 'flat-2d',
  name: { id: 'Vektor Flat 2D', en: 'Flat 2D Explainer' },
  description: {
    id: 'Gaya explainer vektor 2D modern yang bersih, cerah berenergi di atas navy dalam dengan aksen koral & toska.',
    en: 'Crisp, modern flat vector explainer aesthetics with coral and teal accents on deep navy.',
  },
  category: '2d',
  tokens: {
    palette: {
      bg: '#0E1F2F',
      bg2: '#1B344D',
      surface: '#162A3E',
      ink: '#F7F4EC',
      primary: '#FF6B5B',
      accent: '#FFD166',
      accent2: '#4ECDC4',
      outline: '#091521',
    },
    fonts: { display: '"Plus Jakarta Sans", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
    radius: 14,
    strokeWidth: 0,
  },
  motion: {
    description: 'Bouncy flat vector pops and crisp geometric slides',
    easings: ['easeOutBack', 'easeOutExpo', 'easeInOutQuad'],
    enterFrames: 20,
    exitFrames: 12,
    stagger: 4,
    transitions: ['slide', 'wipe', 'crossfade'],
  },
  captionPreset: 'bold-pop',
  musicMoods: ['upbeat-tech', 'modern-explainer'],
  defaultVoiceStyle: 'cerah, ramah, energik namun mudah diikuti',
  requires3d: false,
  look: FLAT_LOOK,
  textTreatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  recipes: ['hero-landscape-title', 'object-spotlight', 'map-journey', 'list-cards', 'big-number', 'outro-cta'],
  directorNotes: 'Clean geometric silhouettes without heavy outlines; vibrant coral ($primary), warm yellow ($accent), and teal ($accent2).',
  visualVocabulary: ['flat vector shapes', 'rounded cards', 'bright coral accents', 'parallax hills'],
  do: ['Gunakan blok warna datar bersih tanpa stroke gelap berat', 'Beri stagger 4 frame antar elemen'],
  dont: ['Jangan menumpuk teks di atas ilustrasi utama'],
  styleGuide: '# Style Guide — Flat 2D\n- Bentuk geometris datar tanpa outline berat; pakai `$primary` koral, `$accent` kuning, `$accent2` toska.',
  fewShotScenes: [
    withKitAndOrnament(buildRecipeScene('hero-landscape-title', { title: 'Mulai ==Ide== Besarmu', subtitle: 'Dari Konsep Ke Video', hero: { libraryId: 'flat/rocket-vector' } }, fCtx, { id: 'flat-g1', storyboardId: 'sb-flat-1', name: 'Pembuka Roket' }), 'flat/geometric-horizon'),
    withKitAndOrnament(buildRecipeScene('object-spotlight', { title: 'Sebarkan ==Pesan== Jelas', hero: { libraryId: 'flat/megaphone' }, callouts: ['Cepat dipahami', 'Visual tajam'] }, fCtx, { id: 'flat-g2', storyboardId: 'sb-flat-2', name: 'Sorot Megafon' })),
    withKitAndOrnament(buildRecipeScene('map-journey', { title: 'Peta ==Langkah== Produk', map: { libraryId: 'flat/compass-badge' }, route: [[0.2, 0.72], [0.5, 0.45], [0.82, 0.3]], traveler: { libraryId: 'flat/rocket-vector' } }, fCtx, { id: 'flat-g3', storyboardId: 'sb-flat-3', name: 'Perjalanan Vektor' })),
    withKitAndOrnament(buildRecipeScene('list-cards', { title: 'Tiga ==Keunggulan== Utama', items: [{ title: 'Cepat', hero: { libraryId: 'flat/rocket-vector' } }, { title: 'Rapi', hero: { libraryId: 'flat/compass-badge' } }, { title: 'Siap Tayang', hero: { libraryId: 'flat/megaphone' } }] }, fCtx, { id: 'flat-g4', storyboardId: 'sb-flat-4', name: 'Daftar Kartu' })),
    withKitAndOrnament(buildRecipeScene('big-number', { value: 3, unit: '×', context: 'Lebih ==Cepat== Produksi', hero: { libraryId: 'flat/rocket-vector' } }, fCtx, { id: 'flat-g5', storyboardId: 'sb-flat-5', name: 'Angka Sorotan' })),
    withKitAndOrnament(buildRecipeScene('outro-cta', { cta: 'Buat Video ==Pertama== Gratis', hero: { libraryId: 'flat/megaphone' } }, fCtx, { id: 'flat-g6', storyboardId: 'sb-flat-6', name: 'Penutup CTA' })),
  ],
  library: {
    props: FLAT_PROPS,
    kits: FLAT_KITS,
    ornaments: [],
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [{ id: 'flat-crisp', kind: 'lut', themeId: 'flat-2d', tags: { id: ['tajam'], en: ['crisp'] }, description: 'LUT kontras bersih', license: ALPHA_ASSET_LICENSE, author: ALPHA_ASSET_AUTHOR }],
  },
};

function makeKineticScene(id: string, name: string, quoteText: string, authorName: string): SceneData {
  const s = buildRecipeScene('quote-kinetic', { quote: quoteText, attribution: authorName }, kCtx, {
    id,
    storyboardId: `sb-${id}`,
    name,
  });
  return {
    ...s,
    ambient: [{ preset: 'particles-dust', intensity: 0.25 }, { preset: 'bob', intensity: 0.2 }],
    transitionIn: { type: 'wipe', duration: 10, direction: 'right' },
  };
}

export const kineticTypeTheme: ThemeDefinition = {
  id: 'kinetic-type',
  name: { id: 'Tipografi Kinetik', en: 'Kinetic Typography' },
  description: {
    id: 'Kata demi kata meledak presisi dengan ritme cepat di panggung hitam arang beraksen cyan & kuning listrik.',
    en: 'High-contrast punchy kinetic typography synced for bold statements and quotes.',
  },
  category: 'typography',
  tokens: {
    palette: {
      bg: '#0E0E12',
      bg2: '#1C1C24',
      surface: '#17171E',
      ink: '#FAFAFA',
      primary: '#00F5D4',
      accent: '#FFBE0B',
      accent2: '#8338EC',
      outline: '#050507',
    },
    fonts: { display: '"Plus Jakarta Sans", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
    radius: 6,
    strokeWidth: 3,
  },
  motion: {
    description: 'Snappy Expo kinetic word beats and sharp directional wipes',
    easings: ['easeOutExpo', 'easeOutCubic'],
    enterFrames: 16,
    exitFrames: 10,
    stagger: 3,
    transitions: ['wipe', 'whip-pan', 'cut'],
  },
  captionPreset: 'bold-pop',
  musicMoods: ['electronic-beat', 'percussive-drive'],
  defaultVoiceStyle: 'tegas, berirama cepat, artikulasi tajam',
  requires3d: false,
  look: KINETIC_LOOK,
  textTreatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  recipes: ['quote-kinetic', 'big-number', 'versus-compare', 'outro-cta'],
  directorNotes: 'Lead with `quote-kinetic` recipe: massive bold words, ==highlighted== keywords in electric cyan/yellow, crisp geometric ornaments.',
  visualVocabulary: ['kinetic quotes', 'chevron bursts', 'minimal charcoal stage', 'high-contrast ink'],
  do: ['Gunakan `quote-kinetic` sebagai tulang punggung adegan', 'Tandai tepat satu kata kunci ==sorot== per frasa'],
  dont: ['Jangan memenuhi layar dengan ilustrasi penuh saat kata adalah fokus utama'],
  styleGuide: '# Style Guide — Kinetic Typography\n- Fokus pada ritme tipografi `quote-kinetic` berkecepatan `enterFrames: 16`, kontras ultra tinggi di atas `#0E0E12`.',
  fewShotScenes: [
    makeKineticScene('kt-g1', 'Hook Pernyataan', 'Jangan Hanya ==Bicara== Tunjukkan', 'Pembuka'),
    makeKineticScene('kt-g2', 'Fokus Satu Ide', 'Satu ==Ide== Mengubah Segalanya', 'Bagian 2'),
    makeKineticScene('kt-g3', 'Kecepatan Eksekusi', 'Ritme ==Tepat== Memikat Perhatian', 'Bagian 3'),
    makeKineticScene('kt-g4', 'Kontras Pesan', 'Bukan Panjangnya Tapi ==Ketajaman==', 'Bagian 4'),
    makeKineticScene('kt-g5', 'Angka Dampak', 'Tiga ==Detik== Menentukan Semua', 'Bagian 5'),
    makeKineticScene('kt-g6', 'Penutup Kuat', 'Mulai ==Hari Ini== Sekarang', 'Penutup'),
  ],
  library: {
    props: [],
    kits: [],
    ornaments: KINETIC_ORNAMENTS,
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [],
  },
};
