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
    desc: 'Rak server isometrik bertingkat dengan lampu indikator.',
    idTags: ['server', 'cloud', 'isometrik'],
    enTags: ['server', 'cloud', 'isometric'],
    parts: [pSpec('body', [0.5, 0.5], 'bob'), pSpec('leds', [0.5, 0.3], 'flicker')],
    body: `${part('body', '<polygon points="100,24 168,58 168,144 100,178 32,144 32,58" fill="var(--p-primary)" stroke="var(--p-outline)" stroke-width="3"/><polygon points="100,24 168,58 100,92 32,58" fill="var(--p-accent2)" stroke="var(--p-outline)" stroke-width="3"/>')}${part('leds', '<circle cx="122" cy="108" r="5" fill="var(--p-accent)"/><circle cx="140" cy="99" r="5" fill="var(--p-ink)"/>')}`,
  }),
  makeProp('isometric-3d', {
    id: 'iso/cloud-node',
    desc: 'Node awan komputasi isometrik bersih.',
    idTags: ['awan', 'node', 'jaringan'],
    enTags: ['cloud', 'node', 'network'],
    parts: [pSpec('cloud', [0.5, 0.5], 'bob')],
    body: part('cloud', '<rect x="38" y="64" width="124" height="72" rx="36" fill="var(--p-surface)" stroke="var(--p-primary)" stroke-width="4"/><circle cx="80" cy="68" r="28" fill="var(--p-surface)" stroke="var(--p-primary)" stroke-width="4"/><circle cx="124" cy="76" r="22" fill="var(--p-accent)" fill-opacity="0.8"/>'),
  }),
  makeProp('isometric-3d', {
    id: 'iso/data-cube',
    desc: 'Kubus data isometrik berlapis dengan inti bercahaya.',
    idTags: ['kubus', 'data', 'blok'],
    enTags: ['cube', 'data', 'block'],
    parts: [pSpec('cube', [0.5, 0.5], 'bob')],
    body: part('cube', '<polygon points="100,26 164,62 164,138 100,174 36,138 36,62" fill="var(--p-accent)" stroke="var(--p-outline)" stroke-width="3"/><polygon points="100,26 164,62 100,98 36,62" fill="var(--p-primary)"/>'),
  }),
];

const ISO_KITS = [
  makeKit('isometric-3d', {
    id: 'iso/grid-stage',
    desc: 'Panggung grid isometrik bersih untuk teknologi dan SaaS.',
    idTags: ['grid', 'panggung', 'isometrik'],
    enTags: ['grid', 'stage', 'isometric'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob'), pSpec('grid', [0.5, 0.7], 'sway')],
    body: `${part('sky', '<rect x="0" y="0" width="360" height="240" fill="var(--p-bg)"/>')}${part('grid', '<path d="M20 190 L180 120 L340 190 L180 235 Z" fill="var(--p-bg2)" stroke="var(--p-primary)" stroke-opacity="0.35" stroke-width="2"/>')}`,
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
    desc: 'Latar pegunungan senja low-poly untuk panggung diorama 3D.',
    idTags: ['senja', 'diorama', 'lowpoly'],
    enTags: ['dusk', 'diorama', 'lowpoly'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob')],
    body: part('sky', '<rect x="0" y="0" width="360" height="240" fill="var(--p-bg)"/><polygon points="0,240 90,115 190,240" fill="var(--p-bg2)"/><polygon points="140,240 250,95 360,240" fill="var(--p-surface)"/>'),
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
