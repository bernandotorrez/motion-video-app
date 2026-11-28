import type { SceneData } from '@gerak/scene-spec';
import { buildRecipeScene } from '../recipes/index';
import { makeContext, type RecipeTheme } from '../recipes/kit';
import { ALPHA_ASSET_AUTHOR, ALPHA_ASSET_LICENSE, makeKit, makeOrnament, makeProp, part, pSpec } from '../_svg/svgHelpers';
import type { ThemeDefinition } from '../types';

const ISO_LOOK: ThemeDefinition['look'] = {
  vignette: { strength: 0.14, softness: 0.6 },
  bloom: { threshold: 0.85, intensity: 0.15 },
};

const LOWPOLY_LOOK: ThemeDefinition['look'] = {
  vignette: { strength: 0.25, softness: 0.55 },
  grain: { amount: 0.04, size: 1.5, animated: true },
  bloom: { threshold: 0.78, intensity: 0.24 },
};

const isoRecipeTheme: RecipeTheme = {
  colors: {
    bg: '#EFF5FA',
    bg2: '#DCE9F5',
    surface: '#FFFFFF',
    ink: '#1E2A3A',
    primary: '#3B6FD8',
    accent: '#FF8A4C',
    accent2: '#3AB795',
  },
  motion: { stagger: 4, enterFrames: 20, easing: 'easeOutCubic' },
  treatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  look: ISO_LOOK,
};

const lowpolyRecipeTheme: RecipeTheme = {
  colors: {
    bg: '#1D1836',
    bg2: '#3B2854',
    surface: '#2B2145',
    ink: '#FFF3E6',
    primary: '#FF7B54',
    accent: '#FFB26B',
    accent2: '#5BC0BE',
  },
  motion: { stagger: 5, enterFrames: 22, easing: 'easeOutExpo' },
  treatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  look: LOWPOLY_LOOK,
};

const ISO_PROPS = [
  makeProp('isometric-3d', {
    id: 'iso/server-rack',
    desc: 'Rak server isometrik bertingkat dengan lampu indikator berpendar.',
    idTags: ['server', 'cloud', 'isometrik'],
    enTags: ['server', 'cloud', 'isometric'],
    parts: [pSpec('body', [0.5, 0.5], 'bob'), pSpec('leds', [0.5, 0.3], 'flicker')],
    body: [
      '<defs>' +
        '<linearGradient id="iso-srv-l" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="var(--p-ink)" stop-opacity="0.75"/></linearGradient>' +
        '<linearGradient id="iso-srv-r" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--p-primary)" stop-opacity="0.82"/><stop offset="100%" stop-color="var(--p-outline)"/></linearGradient>' +
        '<linearGradient id="iso-srv-t" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--p-surface)"/><stop offset="100%" stop-color="var(--p-accent2)"/></linearGradient>' +
      '</defs>',
      part(
        'body',
        '<polygon points="100,24 168,58 100,92 32,58" fill="url(#iso-srv-t)" stroke="var(--p-outline)" stroke-width="2"/>' +
        '<polygon points="32,58 100,92 100,178 32,144" fill="url(#iso-srv-l)" stroke="var(--p-outline)" stroke-width="2"/>' +
        '<polygon points="100,92 168,58 168,144 100,178" fill="url(#iso-srv-r)" stroke="var(--p-outline)" stroke-width="2"/>' +
        '<path d="M44 86 L92 110 M44 110 L92 134 M44 134 L92 158" stroke="var(--p-surface)" stroke-width="3" stroke-opacity="0.35"/>' +
        '<polygon points="100,24 168,58 100,92" fill="var(--p-surface)" opacity="0.22"/>',
      ),
      part(
        'leds',
        '<circle cx="118" cy="108" r="5" fill="var(--p-accent)"/><circle cx="136" cy="99" r="5" fill="var(--p-accent2)"/><circle cx="152" cy="91" r="4.5" fill="var(--p-surface)"/><line x1="112" y1="130" x2="154" y2="110" stroke="var(--p-accent)" stroke-width="4" opacity="0.85"/>',
      ),
    ].join(''),
  }),
  makeProp('isometric-3d', {
    id: 'iso/cloud-node',
    desc: 'Node awan komputasi isometrik bersih dengan cincin koneksi berpendar.',
    idTags: ['awan', 'node', 'jaringan'],
    enTags: ['cloud', 'node', 'network'],
    parts: [pSpec('cloud', [0.5, 0.5], 'bob')],
    body: [
      '<defs><linearGradient id="iso-cld" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-surface)"/><stop offset="100%" stop-color="var(--p-bg2)"/></linearGradient></defs>',
      part(
        'cloud',
        '<ellipse cx="100" cy="148" rx="64" ry="18" fill="none" stroke="var(--p-accent)" stroke-width="3" stroke-dasharray="7 6" opacity="0.75"/>' +
        '<path d="M44 128 C26 128 24 100 44 94 C48 64 82 54 104 68 C118 52 150 60 154 84 C174 88 176 128 152 128 Z" fill="url(#iso-cld)" stroke="var(--p-primary)" stroke-width="3.5"/>' +
        '<path d="M58 88 C66 72 86 68 100 76" fill="none" stroke="var(--p-surface)" stroke-width="4" opacity="0.85"/>' +
        '<circle cx="100" cy="102" r="14" fill="var(--p-accent)" opacity="0.9"/><circle cx="100" cy="102" r="6" fill="var(--p-surface)"/>',
      ),
    ].join(''),
  }),
  makeProp('isometric-3d', {
    id: 'iso/data-cube',
    desc: 'Kubus data isometrik berlapis dengan inti berpendar.',
    idTags: ['kubus', 'data', 'blok'],
    enTags: ['cube', 'data', 'block'],
    parts: [pSpec('cube', [0.5, 0.5], 'bob')],
    body: [
      '<defs>' +
        '<linearGradient id="iso-cub-t" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--p-accent)"/><stop offset="100%" stop-color="var(--p-primary)"/></linearGradient>' +
        '<linearGradient id="iso-cub-l" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="var(--p-ink)"/></linearGradient>' +
      '</defs>',
      part(
        'cube',
        '<polygon points="100,26 164,62 100,98 36,62" fill="url(#iso-cub-t)" stroke="var(--p-outline)" stroke-width="2"/>' +
        '<polygon points="36,62 100,98 100,174 36,138" fill="url(#iso-cub-l)" stroke="var(--p-outline)" stroke-width="2"/>' +
        '<polygon points="100,98 164,62 164,138 100,174" fill="var(--p-accent2)" stroke="var(--p-outline)" stroke-width="2"/>' +
        '<polygon points="100,48 134,67 100,86 66,67" fill="var(--p-surface)" opacity="0.35"/>',
      ),
    ].join(''),
  }),
  makeProp('isometric-3d', {
    id: 'iso/cutaway-engine',
    desc: 'Potongan isometrik mesin turbin/jet dengan bilah kipas dan inti energi berpendar.',
    idTags: ['mesin', 'turbin', 'jet', 'cutaway', 'isometrik', 'bongkar'],
    enTags: ['engine', 'turbine', 'jet', 'cutaway', 'isometric', 'diagram'],
    parts: [pSpec('casing', [0.5, 0.5], 'bob'), pSpec('rotor', [0.32, 0.5], 'spin'), pSpec('core', [0.65, 0.5], 'flicker')],
    aspect: 1.2, width: 240, height: 200,
    body: [
      '<defs>' +
        '<linearGradient id="iso-eng-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-surface)"/><stop offset="55%" stop-color="var(--p-bg2)"/><stop offset="100%" stop-color="var(--p-primary)"/></linearGradient>' +
        '<linearGradient id="iso-eng-c" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="var(--p-accent2)"/><stop offset="60%" stop-color="var(--p-accent)"/><stop offset="100%" stop-color="var(--p-primary)"/></linearGradient>' +
      '</defs>',
      part(
        'casing',
        '<path d="M52 54 L178 64 C202 68 206 132 178 138 L52 146 C30 144 26 58 52 54 Z" fill="url(#iso-eng-b)" stroke="var(--p-outline)" stroke-width="2.5"/>' +
        '<path d="M74 68 L170 74 L170 124 L74 128 Z" fill="var(--p-ink)" opacity="0.88"/>',
        '0.5,0.5',
      ),
      part(
        'core',
        '<rect x="86" y="84" width="76" height="30" rx="12" fill="url(#iso-eng-c)"/>' +
        '<path d="M180 86 L224 76 L216 100 L224 124 L180 114 Z" fill="var(--p-accent)" opacity="0.72"/>',
        '0.65,0.5',
      ),
      part(
        'rotor',
        '<ellipse cx="64" cy="100" rx="18" ry="42" fill="var(--p-primary)" stroke="var(--p-outline)" stroke-width="2.5"/>' +
        '<line x1="64" y1="60" x2="64" y2="140" stroke="var(--p-surface)" stroke-width="3"/><line x1="48" y1="100" x2="80" y2="100" stroke="var(--p-surface)" stroke-width="3"/>' +
        '<circle cx="64" cy="100" r="8" fill="var(--p-accent)"/>',
        '0.32,0.5',
      ),
    ].join(''),
  }),
  makeProp('isometric-3d', {
    id: 'iso/cutaway-house',
    desc: 'Diorama potongan isometrik ruangan rumah berlapis untuk explainer arsitektur dan bongkar sistem.',
    idTags: ['rumah', 'ruangan', 'arsitektur', 'bongkar', 'cutaway', 'isometrik'],
    enTags: ['house', 'room', 'architecture', 'cutaway', 'isometric', 'interior'],
    parts: [pSpec('shell', [0.5, 0.7], 'bob'), pSpec('detail', [0.5, 0.5], 'flicker')],
    body: [
      '<defs><linearGradient id="iso-hs-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-surface)"/><stop offset="100%" stop-color="var(--p-bg2)"/></linearGradient></defs>',
      part(
        'shell',
        '<polygon points="100,174 28,136 100,98 172,136" fill="var(--p-accent2)" stroke="var(--p-outline)" stroke-width="2"/>' +
        '<polygon points="28,136 28,62 100,26 100,98" fill="url(#iso-hs-w)" stroke="var(--p-outline)" stroke-width="2"/>' +
        '<polygon points="100,98 100,26 172,62 172,136" fill="var(--p-primary)" opacity="0.22" stroke="var(--p-outline)" stroke-width="2"/>' +
        '<polygon points="44,128 84,108 112,122 72,142" fill="var(--p-primary)" stroke="var(--p-outline)" stroke-width="1.8"/>',
        '0.5,0.7',
      ),
      part(
        'detail',
        '<polygon points="122,74 156,92 156,120 122,102" fill="var(--p-accent)" opacity="0.82" stroke="var(--p-outline)" stroke-width="1.6"/>' +
        '<circle cx="72" cy="82" r="7" fill="var(--p-accent)"/>',
        '0.5,0.5',
      ),
    ].join(''),
  }),
];

const ISO_KITS = [
  makeKit('isometric-3d', {
    id: 'iso/grid-stage',
    desc: 'Panggung grid isometrik berlapis paralaks untuk teknologi, cutaway, dan SaaS.',
    idTags: ['grid', 'panggung', 'isometrik'],
    enTags: ['grid', 'stage', 'isometric'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob'), pSpec('far', [0.5, 0.7], 'sway'), pSpec('near', [0.5, 0.85], 'bob')],
    body: [
      '<defs><radialGradient id="iso-st-g" cx="50%" cy="42%" r="55%"><stop offset="0%" stop-color="var(--p-surface)" stop-opacity="0.9"/><stop offset="100%" stop-color="var(--p-bg)" stop-opacity="0"/></radialGradient></defs>',
      part('sky', '<rect x="0" y="0" width="360" height="240" fill="url(#iso-st-g)"/>', '0.5,0.5'),
      part('far', '<path d="M0 156 L180 78 L360 156 M0 186 L180 108 L360 186 M40 240 L220 162 M140 240 L320 162 M320 240 L140 162 M220 240 L40 162" fill="none" stroke="var(--p-primary)" stroke-opacity="0.18" stroke-width="1.4"/>', '0.5,0.7'),
      part('near', '<polygon points="28,188 180,122 332,188 180,236" fill="var(--p-bg2)" stroke="var(--p-primary)" stroke-opacity="0.38" stroke-width="2"/><polygon points="58,188 180,136 302,188 180,224" fill="var(--p-surface)" opacity="0.6"/>', '0.5,0.85'),
    ].join(''),
  }),
];

const ISO_ORNAMENTS = [
  makeOrnament('isometric-3d', {
    id: 'iso/corner-cube',
    desc: 'Ornamen sudut kubus kecil isometrik.',
    idTags: ['kubus', 'sudut'],
    enTags: ['cube', 'corner'],
    body: part('ornament', '<polygon points="40,20 66,34 66,64 40,78 14,64 14,34" fill="var(--p-accent)" stroke="var(--p-outline)" stroke-width="2"/>'),
  }),
];

const isoCtx = makeContext({ aspect: '9:16', durationInFrames: 120, theme: isoRecipeTheme });

function makeIso3dScene(id: string, name: string, libraryId: string, camMove: 'orbit' | 'dolly-in' | 'pan', titleText: string): SceneData {
  const quote = buildRecipeScene('quote-kinetic', { quote: titleText }, isoCtx, { id, storyboardId: `sb-${id}`, name });
  return {
    ...quote,
    recipe: 'object-spotlight',
    stage3d: {
      camera: { type: 'orthographic', position: [5, 4, 5], lookAt: [0, 0.6, 0], move: camMove, moveAmount: 1.2 },
      lights: 'studio-soft',
      environment: 'grid',
    },
    elements: [
      {
        id: `${id}-m1`,
        type: 'model3d',
        name: 'Model Utama',
        from: 0,
        libraryId,
        material: 'soft-pbr',
        transform: { x: 0, y: 0 },
        position3d: [0, 0, 0],
        enter: { preset: 'pop', duration: 18, easing: 'easeOutExpo' },
      },
      {
        id: `${id}-m2`,
        type: 'model3d',
        name: 'Aksen Kubus',
        from: 6,
        primitive: 'cube',
        material: 'glossy',
        transform: { x: 0, y: 0 },
        position3d: [2.2, 0.4, -1.2],
        scale3d: [0.6, 0.6, 0.6],
      },
      ...quote.elements.map((e, idx) =>
        e.type === 'text'
          ? {
              ...e,
              text: titleText,
              transform: { ...e.transform, y: 240 + idx * 80 },
            }
          : e,
      ),
    ],
    ambient: [{ preset: 'particles-dust', intensity: 0.25 }, { preset: 'bob', intensity: 0.3 }],
    transitionIn: { type: 'crossfade', duration: 12 },
  };
}

export const isometric3dTheme: ThemeDefinition = {
  id: 'isometric-3d',
  name: { id: 'Isometrik 3D', en: 'Isometric 3D' },
  description: {
    id: 'Visual explainer teknologi & arsitektur sistem ber kamera ortografik 3D rapi dan pencahayaan studio lembut.',
    en: 'Clean orthographic 3D explainer visuals for tech architecture and SaaS with soft studio lighting.',
  },
  category: '3d',
  tokens: {
    palette: {
      bg: '#EFF5FA',
      bg2: '#DCE9F5',
      surface: '#FFFFFF',
      ink: '#1E2A3A',
      primary: '#3B6FD8',
      accent: '#FF8A4C',
      accent2: '#3AB795',
      outline: '#1E2A3A',
    },
    fonts: { display: '"Plus Jakarta Sans", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
    radius: 14,
    strokeWidth: 2,
  },
  motion: {
    description: 'Clean orthographic snaps with steady dolly and orbit sweeps',
    easings: ['easeOutCubic', 'easeOutExpo', 'easeInOutQuad'],
    enterFrames: 20,
    exitFrames: 12,
    stagger: 4,
    transitions: ['crossfade', 'slide', 'wipe'],
  },
  captionPreset: 'clean',
  musicMoods: ['tech-uplift', 'minimal-ambient'],
  defaultVoiceStyle: 'informatif modern, jelas, bertempo terstruktur',
  requires3d: true,
  look: ISO_LOOK,
  textTreatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  recipes: ['object-spotlight', 'cutaway-diagram', 'list-cards', 'versus-compare', 'outro-cta'],
  directorNotes: 'Orthographic Stage3D explainer with server, cloud nodes, and soft-pbr geometry on subtle isometric grid.',
  visualVocabulary: ['orthographic camera', 'isometric grid', 'cloud nodes', 'server blocks', 'clean tech UI'],
  do: ['Gunakan kamera orthographic agar garis sejajar rapi', 'Jaga kontras teks gelap di atas kanvas biru pucat'],
  dont: ['Jangan memakai grain film tebal pada tampilan isometrik bersih'],
  styleGuide: '# Style Guide — Isometric 3D\n- Kamera ortografik + pencahayaan `studio-soft`.\n- Gunakan model `iso/*` dan primitive kubus/silinder bermaterial `soft-pbr`.',
  fewShotScenes: [
    makeIso3dScene('iso-g1', 'Arsitektur Cloud', 'iso/server-rack', 'orbit', 'Infrastruktur ==Cloud== Modern'),
    makeIso3dScene('iso-g2', 'Jaringan Node', 'iso/cloud-node', 'pan', 'Sinkronisasi Data ==Instan=='),
    makeIso3dScene('iso-g3', 'Skalabilitas Sistem', 'iso/data-cube', 'dolly-in', 'Tumbuh Hingga ==10x== Lebih Cepat'),
  ],
  library: {
    props: ISO_PROPS,
    kits: ISO_KITS,
    ornaments: ISO_ORNAMENTS,
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [{ id: 'iso-clean', kind: 'lut', themeId: 'isometric-3d', tags: { id: ['bersih'], en: ['clean'] }, description: 'LUT netral bersih', license: ALPHA_ASSET_LICENSE, author: ALPHA_ASSET_AUTHOR }],
  },
};

const LOWPOLY_PROPS = [
  makeProp('lowpoly-3d', {
    id: 'lowpoly/pine-tree',
    desc: 'Pohon pinus low-poly bertingkat bersudut tajam.',
    idTags: ['pohon', 'alam', 'lowpoly'],
    enTags: ['tree', 'nature', 'lowpoly'],
    parts: [pSpec('tree', [0.5, 0.85], 'sway')],
    body: part('tree', '<rect x="92" y="136" width="16" height="44" fill="var(--p-accent)"/><polygon points="100,26 146,100 54,100" fill="var(--p-accent2)"/><polygon points="100,64 156,144 44,144" fill="var(--p-primary)"/>'),
  }),
  makeProp('lowpoly-3d', {
    id: 'lowpoly/mountain',
    desc: 'Puncak gunung geometris bersegi faset dengan tudung salju.',
    idTags: ['gunung', 'puncak', 'lowpoly'],
    enTags: ['mountain', 'peak', 'lowpoly'],
    parts: [pSpec('peak', [0.5, 0.9], 'bob')],
    body: part('peak', '<polygon points="100,22 178,176 22,176" fill="var(--p-primary)"/><polygon points="100,22 128,76 88,68 72,76" fill="var(--p-ink)"/>'),
  }),
  makeProp('lowpoly-3d', {
    id: 'lowpoly/rocket',
    desc: 'Roket faset low-poly berujung tajam dan pendorong berpendar.',
    idTags: ['roket', 'orbit', 'lowpoly'],
    enTags: ['rocket', 'orbit', 'lowpoly'],
    parts: [pSpec('rocket', [0.5, 0.5], 'bob')],
    body: part('rocket', '<polygon points="100,20 130,88 122,152 78,152 70,88" fill="var(--p-primary)"/><polygon points="82,152 118,152 100,188" fill="var(--p-accent)"/>'),
  }),
];

const LOWPOLY_KITS = [
  makeKit('lowpoly-3d', {
    id: 'lowpoly/dusk-horizon',
    desc: 'Latar pegunungan senja low-poly berlapis paralaks untuk panggung diorama 3D.',
    idTags: ['senja', 'diorama', 'lowpoly'],
    enTags: ['dusk', 'diorama', 'lowpoly'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob'), pSpec('far', [0.5, 0.85], 'sway'), pSpec('near', [0.5, 0.9], 'bob')],
    body: [
      '<defs>' +
        '<radialGradient id="lp-sun" cx="50%" cy="38%" r="46%"><stop offset="0%" stop-color="var(--p-accent)" stop-opacity="0.65"/><stop offset="55%" stop-color="var(--p-primary)" stop-opacity="0.22"/><stop offset="100%" stop-color="var(--p-bg)" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="lp-pk" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-surface)"/><stop offset="100%" stop-color="var(--p-bg)"/></linearGradient>' +
      '</defs>',
      part('sky', '<rect x="0" y="0" width="360" height="240" fill="url(#lp-sun)"/><circle cx="180" cy="86" r="28" fill="var(--p-accent)" opacity="0.82"/><circle cx="64" cy="34" r="1.6" fill="var(--p-ink)"/><circle cx="292" cy="42" r="2" fill="var(--p-ink)"/><circle cx="238" cy="24" r="1.4" fill="var(--p-accent2)"/>', '0.5,0.5'),
      part('far', '<polygon points="0,240 84,112 178,240" fill="var(--p-bg2)"/><polygon points="84,112 126,174 84,240" fill="var(--p-outline)" opacity="0.25"/><polygon points="148,240 256,92 360,240" fill="var(--p-bg2)" opacity="0.88"/><polygon points="256,92 308,166 256,240" fill="var(--p-outline)" opacity="0.28"/>', '0.5,0.85'),
      part('near', '<polygon points="0,240 62,162 146,204 224,158 312,196 360,168 360,240" fill="url(#lp-pk)"/><polyline points="0,240 62,162 146,204 224,158 312,196 360,168" fill="none" stroke="var(--p-accent)" stroke-width="1.4" opacity="0.4"/>', '0.5,0.9'),
    ].join(''),
  }),
];

const lpCtx = makeContext({ aspect: '9:16', durationInFrames: 120, theme: lowpolyRecipeTheme });

function makeLowpolyScene(id: string, name: string, libraryId: string, lights: 'sunset' | 'night' | 'dramatic', titleText: string): SceneData {
  const quote = buildRecipeScene('quote-kinetic', { quote: titleText }, lpCtx, { id, storyboardId: `sb-${id}`, name });
  return {
    ...quote,
    recipe: 'hero-landscape-title',
    stage3d: {
      camera: { type: 'perspective', fov: 44, position: [4.5, 2.8, 5.5], lookAt: [0, 0.8, 0], move: 'orbit', moveAmount: 1.4 },
      lights,
      environment: 'floor',
      fog: { color: '#1D1836', near: 6, far: 18 },
    },
    elements: [
      {
        id: `${id}-m1`,
        type: 'model3d',
        name: 'Diorama Low-Poly',
        from: 0,
        libraryId,
        material: 'matte',
        transform: { x: 0, y: 0 },
        position3d: [0, 0, 0],
        enter: { preset: 'scale', duration: 22, easing: 'easeOutExpo' },
      },
      {
        id: `${id}-m2`,
        type: 'model3d',
        name: 'Bola Matahari',
        from: 4,
        primitive: 'sphere',
        material: 'emissive',
        transform: { x: 0, y: 0 },
        position3d: [-2.4, 2.2, -3.0],
        scale3d: [0.7, 0.7, 0.7],
      },
      ...quote.elements.map((e, idx) =>
        e.type === 'text' ? { ...e, text: titleText, transform: { ...e.transform, y: 240 + idx * 80 } } : e,
      ),
    ],
    ambient: [{ preset: 'particles-stars', intensity: 0.5 }, { preset: 'bob', intensity: 0.35 }],
    transitionIn: { type: 'crossfade', duration: 15 },
  };
}

export const lowpoly3dTheme: ThemeDefinition = {
  id: 'lowpoly-3d',
  name: { id: 'Diorama Low-Poly 3D', en: 'Low-Poly 3D' },
  description: {
    id: 'Diorama dunia faset bersudut rendah dengan pencahayaan senja/malam dramatis dan kabut atmosferik.',
    en: 'Faceted diorama landscapes with atmospheric fog and dramatic sunset or starlit lighting.',
  },
  category: '3d',
  tokens: {
    palette: {
      bg: '#1D1836',
      bg2: '#3B2854',
      surface: '#2B2145',
      ink: '#FFF3E6',
      primary: '#FF7B54',
      accent: '#FFB26B',
      accent2: '#5BC0BE',
      outline: '#120E24',
    },
    fonts: { display: '"Plus Jakarta Sans", sans-serif', body: '"Plus Jakarta Sans", sans-serif' },
    radius: 12,
    strokeWidth: 2,
  },
  motion: {
    description: 'Smooth perspective camera orbits through stylized faceted scenes',
    easings: ['easeOutExpo', 'easeInOutSine', 'easeOutQuart'],
    enterFrames: 22,
    exitFrames: 14,
    stagger: 5,
    transitions: ['crossfade', 'zoom', 'wipe'],
  },
  captionPreset: 'clean',
  musicMoods: ['ambient-wonder', 'adventure-synth'],
  defaultVoiceStyle: 'pencerita hangat penuh rasa ingin tahu',
  requires3d: true,
  look: LOWPOLY_LOOK,
  textTreatments: { headline: 'clean-bold', body: 'clean-bold', emphasis: 'label-tag' },
  recipes: ['hero-landscape-title', 'map-journey', 'object-spotlight', 'timeline-strip', 'outro-cta'],
  directorNotes: 'Perspective Stage3D dioramas (`lowpoly/mountain`, `lowpoly/pine-tree`, `lowpoly/rocket`) with fog & dusk/night light presets.',
  visualVocabulary: ['faceted cones', 'dusk twilight', 'atmospheric fog', 'orbital camera'],
  do: ['Aktifkan fog agar objek belakang menyatu lembut dengan cakrawala', 'Pakai material matte atau toon pada model faset'],
  dont: ['Jangan taruh model terlalu dekat ke kamera hingga memotong frustum'],
  styleGuide: '# Style Guide — Low-Poly 3D\n- Kamera perspektif + `fog` lembut dan cahaya `sunset` atau `night`.',
  fewShotScenes: [
    makeLowpolyScene('lp-g1', 'Ekspedisi Puncak', 'lowpoly/mountain', 'sunset', 'Menuju ==Puncak== Tertinggi'),
    makeLowpolyScene('lp-g2', 'Hutan Konservasi', 'lowpoly/pine-tree', 'night', 'Ekosistem ==Hutan== Terjaga'),
    makeLowpolyScene('lp-g3', 'Misi Orbit', 'lowpoly/rocket', 'dramatic', 'Meluncur ke ==Orbit== Baru'),
  ],
  library: {
    props: LOWPOLY_PROPS,
    kits: LOWPOLY_KITS,
    ornaments: [],
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [{ id: 'lowpoly-twilight', kind: 'lut', themeId: 'lowpoly-3d', tags: { id: ['senja'], en: ['twilight'] }, description: 'LUT senja hangat', license: ALPHA_ASSET_LICENSE, author: ALPHA_ASSET_AUTHOR }],
  },
};
