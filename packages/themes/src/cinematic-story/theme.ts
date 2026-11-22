import type { ThemeDefinition } from '../types';
import { ALPHA_ASSET_AUTHOR, ALPHA_ASSET_LICENSE } from '../_svg/svgHelpers';
import { ALPHA_LUTS } from '../_luts/cubeGen';
import { CINE_KITS, CINE_ORNAMENTS, CINE_PROPS } from './library';
import { CINEMATIC_GOLDEN_SCENES } from './examples/golden';
import { cinematicLook } from './look';

export const CINEMATIC_STYLE_GUIDE = `# Style Guide — Cinematic Story (\`cinematic-story\`)

Panduan menggambar aset & adegan untuk tema **Cerita Sinematik** (sejarah, epik, dokumenter naratif).

## 1. Garis & Siluet
- Garis luar halus 2–3 unit (\`var(--p-outline, #09101C)\`) atau siluet tegas tanpa garis tebal berlebihan; gunakan \`stroke-linecap="round"\` dan \`stroke-linejoin="round"\`.
- Prop utama memiliki siluet dramatis yang terbaca jelas dalam ukuran thumbnail 360 px.

## 2. Warna & 3-Nada Pencahayaan
- Selalu gunakan token CSS tema: \`var(--p-primary)\` (emas/subjek utama), \`var(--p-accent)\` (sorotan hangat), \`var(--p-accent2)\` (bayangan bulan/baja), \`var(--p-surface)\` (bidang tengah), \`var(--p-bg2)\` (lapisan jauh), \`var(--p-ink)\` (aksen terang/perak).
- Terapkan minimal 3 tingkat nilai pada tiap objek:
  1. Bidang dasar (\`fill="var(--p-primary)"\` atau \`var(--p-surface)\`).
  2. Bayangan terarah 20–30% lebih gelap (\`fill="var(--p-outline)" opacity="0.28"\`).
  3. Rim light / highlight tipis di sisi cahaya (\`stroke="var(--p-ink)" stroke-opacity="0.55"\`).

## 3. Struktur Part (\`part-*\`) & Pivot
- Setiap elemen bergerak wajib dibungkus \`<g id="part-nama" data-pivot="x,y">\`:
  - Layar kapal / bendera: pivot di tiang (\`0.1,0.5\` atau \`0.5,0.9\`) → \`sway\` / \`flap\`.
  - Api / lentera / obor: pivot di pangkal sumbu (\`0.5,0.9\`) → \`flicker\`.
  - Lambung kapal / ombak: pivot tengah bawah (\`0.5,0.75\`) → \`bob\`.
  - Kompas / roda kemudi: pivot tepat pusat (\`0.5,0.5\`) → \`spin\`.
- Scene kit berlapis wajib punya minimal 3 grup terpisah (\`part-sky\`, \`part-far\`, \`part-mid\`, \`part-near\`) agar parallax kedalaman bekerja.
`;

export const cinematicStoryTheme: ThemeDefinition = {
  id: 'cinematic-story',
  name: { id: 'Cerita Sinematik', en: 'Cinematic Story' },
  description: {
    id: 'Dokumenter naratif berpalet navy malam dan emas dengan kedalaman atmosferik, grain film halus, dan tipografi serif klasik.',
    en: 'Atmospheric documentary storytelling in midnight navy and burnished gold with soft film grain and classic serif typography.',
  },
  category: 'artistic',
  tokens: {
    palette: {
      bg: '#0C1829',
      bg2: '#1A2E4C',
      surface: '#16243B',
      ink: '#F4EBD0',
      primary: '#D4AF37',
      accent: '#FF8C42',
      accent2: '#7EB5D6',
      outline: '#09101C',
      sky: '#12233E',
      sea: '#0E344F',
    },
    fonts: {
      display: '"Cinzel", "Playfair Display", Georgia, serif',
      body: '"Plus Jakarta Sans", sans-serif',
    },
    fontMeta: {
      display: { family: 'Cinzel / Playfair Display', source: 'system-ofl', license: 'OFL-1.1' },
      body: { family: 'Plus Jakarta Sans', source: 'bundled', license: 'OFL-1.1' },
    },
    radius: 10,
    strokeWidth: 2.5,
  },
  motion: {
    description: 'dramatic, deliberate Expo/Quart entrances with slow atmospheric push-in drift',
    easings: ['easeOutExpo', 'easeOutQuart', 'easeInOutSine'],
    enterFrames: 26,
    exitFrames: 16,
    stagger: 5,
    transitions: ['crossfade', 'wipe', 'whip-pan'],
  },
  captionPreset: 'clean',
  musicMoods: ['orchestral-ambient', 'epic-calm', 'nusantara-cinematic'],
  defaultVoiceStyle: 'narator dokumenter tenang, berwibawa, jeda dramatis',
  requires3d: false,
  look: cinematicLook,
  textTreatments: { headline: 'ink-serif', body: 'clean-bold', emphasis: 'gold-metal' },
  recipes: [
    'hero-landscape-title',
    'object-spotlight',
    'map-journey',
    'versus-compare',
    'timeline-strip',
    'inscription-reveal',
    'quote-kinetic',
    'outro-cta',
  ],
  directorNotes:
    'Atmospheric historical storytelling in rich dark navy ($bg), burnished gold ($primary), and sunset ember ($accent). Frame in thirds with strong chiaroscuro depth, gentle 4-6% camera push-in, Expo/Quart entrances, and gilded keyword emphasis.',
  visualVocabulary: [
    'Nusantara jong ships',
    'midnight harbors',
    'ancient stone temples',
    'brass astrolabes',
    'parchment maps',
    'wax seals',
    'art-deco frames',
    'volcano horizons',
    'moonlight',
    'drifting embers',
  ],
  do: [
    'Layer sky/far terrain at depth >= 0.7 and hero silhouettes at 0.3',
    'Keep 2+ ambient presets (particles-dust/stars/embers + waves-layered/clouds-drift)',
    'Use ink-serif or gold-metal on ==highlighted== headline keywords',
    'Stagger elements 4-6 frames with easeOutExpo or easeOutQuart',
  ],
  dont: [
    'Use bright flat pastels or bubbly cartoon outlines',
    'Use linear easing on entrances',
    'Place center text directly over focal hero silhouette',
  ],
  styleGuide: CINEMATIC_STYLE_GUIDE,
  fewShotScenes: CINEMATIC_GOLDEN_SCENES,
  library: {
    props: CINE_PROPS,
    kits: CINE_KITS,
    ornaments: CINE_ORNAMENTS,
    svg: [],
    lottie: [],
    characters: [],
    textures: [],
    luts: [
      {
        id: 'cinematic-warm',
        kind: 'lut',
        themeId: 'cinematic-story',
        tags: ALPHA_LUTS['cinematic-warm']!.tags,
        description: ALPHA_LUTS['cinematic-warm']!.description,
        cube: ALPHA_LUTS['cinematic-warm']!.cube,
        license: ALPHA_ASSET_LICENSE,
        author: ALPHA_ASSET_AUTHOR,
      },
    ],
  },
};
