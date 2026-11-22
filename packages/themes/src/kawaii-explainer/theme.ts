import type { ThemeDefinition } from '../types';
import { ALPHA_ASSET_AUTHOR, ALPHA_ASSET_LICENSE } from '../_svg/svgHelpers';
import { ALPHA_LUTS } from '../_luts/cubeGen';
import { KAWAII_KITS, KAWAII_ORNAMENTS, KAWAII_PROPS } from './library';
import { KAWAII_GOLDEN_SCENES } from './examples/golden';
import { kawaiiLook } from './look';

export const KAWAII_STYLE_GUIDE = `# Style Guide — Kawaii Explainer (\`kawaii-explainer\`)

Panduan menggambar aset & adegan untuk tema **Kawaii Penjelas** (edukasi ramah, fakta sains populer, benda berwajah ekspresif).

## 1. Garis & Bentuk Ramah
- Outline seragam membulat (\`var(--p-outline, #2A2145)\`, ketebalan 4–5 unit pada \`viewBox="0 0 200 200"\`).
- Sudut lembut dan proporsi gempal (*chibi*) supaya benda mudah ditempeli elemen \`face\` di tengah (\`[0.5, 0.48]\`).

## 2. Palet & 3-Nada Pastel Hangat
- Pakai token tema: \`var(--p-primary)\` (coral hangat), \`var(--p-accent)\` (madu/kuning hangat), \`var(--p-accent2)\` (mint lembut), \`var(--p-surface)\` (putih krem), \`var(--p-bg2)\` (persik muda), \`var(--p-sky)\` (langit biru pastel).
- Gunakan highlight bulat/kapsul putih lembut di sisi kiri atas dan bayangan lengkung lembut di sisi kanan bawah.

## 3. Part & Kesiapan Face Rig
- Bagian tengah benda bersih untuk area tempel wajah (\`face\`), sedangkan bagian pinggir bergerak melalui \`<g id="part-..." data-pivot="...">\` (telinga, daun, nyala roket, cincin planet, asap cangkir).
`;

export const kawaiiExplainerTheme: ThemeDefinition = {
  id: 'kawaii-explainer',
  name: { id: 'Kawaii Penjelas', en: 'Kawaii Explainer' },
  description: {
    id: 'Gaya edukasi ceria bernuansa pastel hangat dengan benda-benda berwajah yang berkedip dan berbicara.',
    en: 'Friendly pastel explainer style featuring expressive blinking and talking objects.',
  },
  category: '2d',
  tokens: {
    palette: {
      bg: '#FFF7EC',
      bg2: '#FFE6CC',
      surface: '#FFFFFF',
      ink: '#2A2145',
      primary: '#C94A29',
      accent: '#F4A236',
      accent2: '#48B5A0',
      outline: '#2A2145',
      sky: '#DFF2FF',
      sea: '#9CD6F7',
    },
    fonts: {
      display: '"Baloo 2", "Fredoka", sans-serif',
      body: '"Plus Jakarta Sans", sans-serif',
    },
    fontMeta: {
      display: { family: 'Baloo 2', source: 'bundled', license: 'OFL-1.1' },
      body: { family: 'Plus Jakarta Sans', source: 'bundled', license: 'OFL-1.1' },
    },
    radius: 22,
    strokeWidth: 4.5,
  },
  motion: {
    description: 'playful, friendly overshoot and springy bounce with blinking and talking face rigs',
    easings: ['easeOutBack', 'spring-snappy', 'spring-bouncy'],
    enterFrames: 18,
    exitFrames: 12,
    stagger: 4,
    transitions: ['slide', 'circle-reveal', 'zoom'],
  },
  captionPreset: 'bold-pop',
  musicMoods: ['playful-marimba', 'curious-plucks', 'upbeat-cozy'],
  defaultVoiceStyle: 'ramah, antusias, ekspresif seperti kreator sains',
  requires3d: false,
  look: kawaiiLook,
  textTreatments: { headline: 'poster-shadow', body: 'label-tag', emphasis: 'chunky-sticker' },
  recipes: [
    'character-explain',
    'big-number',
    'object-spotlight',
    'versus-compare',
    'cutaway-diagram',
    'list-cards',
    'hero-landscape-title',
    'outro-cta',
  ],
  directorNotes:
    'Cheerful pastel explainer aesthetic on warm cream ($bg), deep plum ink ($ink), persimmon coral ($primary), honey amber ($accent), and mint ($accent2). Prefer character-explain and big-number recipes, attach blinking & talking face rigs to focal objects (e.g. kawaii/moon, kawaii/earth), and style headlines with poster-shadow and chunky-sticker.',
  visualVocabulary: [
    'talking moon & earth props with face rig',
    'chibi rockets',
    'pastel planet rings',
    'cute brains & lightbulbs',
    'boba & coffee mugs',
    'label tags',
    'sparkle bursts',
    'soft clouds',
  ],
  do: [
    'Attach a face element (attachTo the focal illustration) with talking: true and expressive eyes',
    'Favor character-explain and big-number recipes with chunky-sticker or poster-shadow headlines',
    'Use easeOutBack with 4-frame stagger and add particles-dust or clouds-drift ambient',
  ],
  dont: [
    'Leave inanimate main props expressionless when storytelling allows a face rig',
    'Use cold dark horror lighting or linear entrances',
    'Cover the character face anchor with headlines',
  ],
  styleGuide: KAWAII_STYLE_GUIDE,
  fewShotScenes: KAWAII_GOLDEN_SCENES,
  library: {
    props: KAWAII_PROPS,
    kits: KAWAII_KITS,
    ornaments: KAWAII_ORNAMENTS,
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [
      {
        id: 'kawaii-pastel',
        kind: 'lut',
        themeId: 'kawaii-explainer',
        tags: ALPHA_LUTS['kawaii-pastel']!.tags,
        description: ALPHA_LUTS['kawaii-pastel']!.description,
        cube: ALPHA_LUTS['kawaii-pastel']!.cube,
        license: ALPHA_ASSET_LICENSE,
        author: ALPHA_ASSET_AUTHOR,
      },
    ],
  },
};
