import type { ThemeDefinition } from '../types';
import { ALPHA_ASSET_AUTHOR, ALPHA_ASSET_LICENSE } from '../_svg/svgHelpers';
import { ALPHA_LUTS } from '../_luts/cubeGen';
import { KIDS_CHARACTERS, KIDS_KITS, KIDS_ORNAMENTS, KIDS_PROPS } from './library';
import { KIDS_GOLDEN_SCENES } from './examples/golden';
import { kidsLook } from './look';

export const KIDS_STYLE_GUIDE = `# Style Guide — Kids Cartoon (\`kids-cartoon\`)

Panduan menggambar prop dan maskot untuk tema **Kartun Anak** (cerah, aman, membulat, penuh semangat).

## 1. Garis & Proporsi Kartun
- Garis luar tebal ramah anak (\`var(--p-outline, #1E1B4B)\`, \`stroke-width="6"\` pada \`viewBox="0 0 200 200"\`).
- Bentuk gempal, sudut tumpul (\`stroke-linecap="round"\`, \`stroke-linejoin="round"\`), tanpa ujung runcing.

## 2. Palet Primer Cerah & 3-Nada
- Pakai token palet tema: \`var(--p-primary)\` (merah ceria), \`var(--p-accent)\` (kuning matahari), \`var(--p-accent2)\` (hijau padang), \`var(--p-sky)\` (langit biru), \`var(--p-surface)\` (putih bersih).
- Tiap objek punya highlight kapsul putih di sisi atas dan bayangan lembut 20% lebih gelap di bagian bawah.

## 3. Struktur Maskot (\`character\`)
- Tiga maskot resmi tema: \`kids/mascot-bear\` (Bara), \`kids/mascot-cat\` (Mimi), dan \`kids/mascot-owl\` (Oli).
- Tiap SVG maskot wajib memuat:
  - \`<g id="part-body" data-pivot="0.5,0.8">\` untuk napas halus.
  - \`<g id="part-eyes">\` dan \`<g id="part-pupils">\` untuk kedip & \`lookAt\`.
  - \`<g id="part-mouth-closed">\` & \`<g id="part-mouth-open">\` — mulut terbuka HANYA saat ada amplitudo voiceover (\`ctx.voiceLevel > 0.05\`).
  - Lima grup pose \`<g id="pose-idle">\`, \`<g id="pose-wave">\`, \`<g id="pose-point">\`, \`<g id="pose-celebrate">\`, \`<g id="pose-think">\`.
`;

export const kidsCartoonTheme: ThemeDefinition = {
  id: 'kids-cartoon',
  name: { id: 'Kartun Anak', en: 'Kids Cartoon' },
  description: {
    id: 'Tema kartun anak yang cerah dan ceria dengan tiga maskot ekspresif, garis tebal membulat, dan gerak membal.',
    en: 'Bright bouncy kids cartoon theme featuring three expressive mascots, chunky dark outlines, and playful motion.',
  },
  category: 'kids',
  tokens: {
    palette: {
      bg: '#CFEFFF',
      bg2: '#9AD8FF',
      surface: '#FFFFFF',
      ink: '#1E1B4B',
      primary: '#C92A2D',
      accent: '#FFD23F',
      accent2: '#2E9E63',
      outline: '#1E1B4B',
      sky: '#BCE6FF',
      sea: '#2E8BC0',
    },
    fonts: {
      display: '"Baloo 2", "Fredoka", sans-serif',
      body: '"Plus Jakarta Sans", sans-serif',
    },
    fontMeta: {
      display: { family: 'Baloo 2', source: 'bundled', license: 'OFL-1.1' },
      body: { family: 'Plus Jakarta Sans', source: 'bundled', license: 'OFL-1.1' },
    },
    radius: 24,
    strokeWidth: 6,
  },
  motion: {
    description: 'bouncy, playful squash-and-stretch overshoot with expressive mascot poses',
    easings: ['spring-bouncy', 'easeOutBack', 'easeOutElastic'],
    enterFrames: 18,
    exitFrames: 12,
    stagger: 4,
    transitions: ['slide', 'circle-reveal', 'zoom'],
  },
  captionPreset: 'kids',
  musicMoods: ['ukulele-happy', 'kids-adventure', 'cheerful-xylophone'],
  defaultVoiceStyle: 'cerita anak yang ceria, hangat, artikulasi jelas dan agak pelan',
  requires3d: false,
  look: kidsLook,
  textTreatments: { headline: 'chunky-sticker', body: 'label-tag', emphasis: 'poster-shadow' },
  recipes: [
    'character-explain',
    'hero-landscape-title',
    'list-cards',
    'versus-compare',
    'object-spotlight',
    'big-number',
    'cutaway-diagram',
    'outro-cta',
  ],
  directorNotes:
    'Bright, bouncy, child-safe cartoon energy on sky blue ($bg), deep navy outlines ($ink/$outline), toybox red ($primary), sunny yellow ($accent), and meadow green ($accent2). Feature the three mascots (kids/mascot-bear, kids/mascot-cat, kids/mascot-owl) using `character` elements (varying poses idle/wave/point/celebrate/think) paired with chunky-sticker headlines.',
  visualVocabulary: [
    'mascots (bear, cat, owl)',
    'puffy clouds',
    'smiling sun',
    'colorful sailboats',
    'rainbows',
    'kites',
    'balloons',
    'butterflies',
    'sunny bay',
  ],
  do: [
    'Use kids/mascot-bear, kids/mascot-cat, or kids/mascot-owl with pose matching the scene action',
    'Use chunky-sticker titles with thick dark outlines and bouncy spring/easeOutBack entrances',
    'Keep sentences short, friendly, and clear for children',
  ],
  dont: [
    'Use dark ominous shadows, thin brittle lines, or harsh scary imagery',
    'Use linear easing on entrances',
    'Crowd the canvas with tiny unreadable text',
  ],
  styleGuide: KIDS_STYLE_GUIDE,
  fewShotScenes: KIDS_GOLDEN_SCENES,
  library: {
    props: KIDS_PROPS,
    kits: KIDS_KITS,
    ornaments: KIDS_ORNAMENTS,
    svg: [],
    lottie: [],
    characters: KIDS_CHARACTERS,
    textures: [],
    luts: [
      {
        id: 'kids-sunny',
        kind: 'lut',
        themeId: 'kids-cartoon',
        tags: ALPHA_LUTS['kids-sunny']!.tags,
        description: ALPHA_LUTS['kids-sunny']!.description,
        cube: ALPHA_LUTS['kids-sunny']!.cube,
        license: ALPHA_ASSET_LICENSE,
        author: ALPHA_ASSET_AUTHOR,
      },
    ],
  },
};
