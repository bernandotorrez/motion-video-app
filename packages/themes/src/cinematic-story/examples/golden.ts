import type { SceneData } from '@gerak/scene-spec';
import { buildRecipeScene } from '../../recipes/index';
import { makeContext, type RecipeTheme } from '../../recipes/kit';
import { cinematicLook } from '../look';

const CINE_RECIPE_THEME: RecipeTheme = {
  colors: {
    bg: '#0C1829',
    bg2: '#1A2E4C',
    surface: '#16243B',
    ink: '#F4EBD0',
    primary: '#D4AF37',
    accent: '#FF8C42',
    accent2: '#7EB5D6',
  },
  motion: { stagger: 5, enterFrames: 26, easing: 'easeOutExpo' },
  treatments: { headline: 'ink-serif', body: 'clean-bold', emphasis: 'gold-metal' },
  look: cinematicLook,
};

const ctx = (frames = 150) => makeContext({ aspect: '9:16', durationInFrames: frames, theme: CINE_RECIPE_THEME });

/** 6 Golden Scenes untuk tema `cinematic-story` (terinspirasi demo Nusantara di design/prototype.html). */
export const CINEMATIC_GOLDEN_SCENES: readonly SceneData[] = [
  {
    ...buildRecipeScene(
      'hero-landscape-title',
      {
        title: 'Kerajaan yang namanya ==HILANG==',
        subtitle: 'Sebuah kisah dari lautan Nusantara',
        hero: { libraryId: 'cine/jong-ship' },
        farLayer: { libraryId: 'cine/mountain-peak' },
        ornament: { libraryId: 'cine/deco-frame' },
      },
      ctx(150),
      { id: 'cine-g1', storyboardId: 'sb-cine-1', name: 'Pembuka — Armada Laut Malam' },
    ),
    sceneKit: { kitId: 'sea-night', variant: 'night-moon' },
    ambient: [{ preset: 'particles-dust', intensity: 0.45 }, { preset: 'waves-layered', intensity: 0.6 }],
    transitionIn: { type: 'crossfade', duration: 15 },
  },
  {
    ...buildRecipeScene(
      'object-spotlight',
      {
        title: 'Armada ==Jong== Penjelajah Samudra',
        hero: { libraryId: 'cine/jong-ship' },
        callouts: ['Dua layar anyaman besar', 'Lambung kayu jati berlapis', 'Melintasi jalur rempah'],
        backdrop: { libraryId: 'cine/moon-glow' },
      },
      ctx(150),
      { id: 'cine-g2', storyboardId: 'sb-cine-2', name: 'Bedah Objek — Kapal Jong' },
    ),
    sceneKit: { kitId: 'harbor-dusk' },
    ambient: [{ preset: 'particles-embers', intensity: 0.4 }, { preset: 'clouds-drift', intensity: 0.5 }],
  },
  {
    ...buildRecipeScene(
      'map-journey',
      {
        title: 'Jalur ==Rempah== Lintas Nusantara',
        map: { libraryId: 'cine/scroll-map' },
        route: [
          [0.14, 0.78],
          [0.38, 0.48],
          [0.64, 0.6],
          [0.86, 0.24],
        ],
        traveler: { libraryId: 'cine/sailboat-lateen' },
      },
      ctx(150),
      { id: 'cine-g3', storyboardId: 'sb-cine-3', name: 'Peta Rute Pelayaran' },
    ),
    ambient: [{ preset: 'particles-dust', intensity: 0.45 }, { preset: 'clouds-drift', intensity: 0.4 }],
  },
  {
    ...buildRecipeScene(
      'versus-compare',
      {
        title: 'Cahaya ==Malam== vs Fajar Pelabuhan',
        left: { label: 'Penjelajahan Malam', hero: { libraryId: 'cine/crescent-moon' } },
        right: { label: 'Menara Pelabuhan', hero: { libraryId: 'cine/watchtower' } },
      },
      ctx(150),
      { id: 'cine-g4', storyboardId: 'sb-cine-4', name: 'Perbandingan Malam & Fajar' },
    ),
    ambient: [{ preset: 'particles-stars', intensity: 0.5 }, { preset: 'particles-dust', intensity: 0.35 }],
  },
  {
    ...buildRecipeScene(
      'timeline-strip',
      {
        title: 'Abad ==Keemasan== Maritim',
        points: [
          { year: '671 M', label: 'Berdirinya pusat dagang', hero: { libraryId: 'cine/ancient-temple' } },
          { year: '775 M', label: 'Armada menguasai selat', hero: { libraryId: 'cine/anchor' } },
          { year: '850 M', label: 'Kompas & navigasi bintang', hero: { libraryId: 'cine/compass-astrolabe' } },
          { year: '990 M', label: 'Puncak perniagaan rempah', hero: { libraryId: 'cine/spice-jar' } },
        ],
      },
      ctx(150),
      { id: 'cine-g5', storyboardId: 'sb-cine-5', name: 'Linimasa Sejarah Maritim' },
    ),
    ambient: [{ preset: 'particles-dust', intensity: 0.45 }, { preset: 'god-rays', intensity: 0.35 }],
  },
  {
    ...buildRecipeScene(
      'inscription-reveal',
      {
        text: 'Jejak sejarah ==Sriwijaya== tetap hidup di tiap ombak Nusantara',
        seal: { libraryId: 'cine/wax-seal' },
        texture: 'parchment',
      },
      ctx(150),
      { id: 'cine-g6', storyboardId: 'sb-cine-6', name: 'Penutup — Prasasti Sejarah' },
    ),
    ambient: [{ preset: 'particles-embers', intensity: 0.4 }, { preset: 'particles-dust', intensity: 0.35 }],
  },
];
