import type { SceneData } from '@gerak/scene-spec';
import { buildRecipeScene } from '../../recipes/index';
import { makeContext, type RecipeTheme } from '../../recipes/kit';
import { kawaiiLook } from '../look';

const KAWAII_RECIPE_THEME: RecipeTheme = {
  colors: {
    bg: '#FFF7EC',
    bg2: '#FFE6CC',
    surface: '#FFFFFF',
    ink: '#2A2145',
    primary: '#C94A29',
    accent: '#F4A236',
    accent2: '#48B5A0',
  },
  motion: { stagger: 4, enterFrames: 18, easing: 'easeOutBack' },
  treatments: { headline: 'poster-shadow', body: 'label-tag', emphasis: 'chunky-sticker' },
  look: kawaiiLook,
};

const ctx = (frames = 150) => makeContext({ aspect: '9:16', durationInFrames: frames, theme: KAWAII_RECIPE_THEME });

/** 6 Golden Scenes untuk tema `kawaii-explainer` ("Kenapa Bulan Mengikuti Kita?"). */
export const KAWAII_GOLDEN_SCENES: readonly SceneData[] = [
  {
    ...buildRecipeScene(
      'character-explain',
      {
        character: { libraryId: 'kawaii/moon' },
        bubble: 'Kenapa ==bulan== seperti mengikuti kita?',
        expression: 'curious',
        prop: { libraryId: 'kawaii/star-buddy' },
      },
      ctx(150),
      { id: 'kaw-g1', storyboardId: 'sb-kaw-1', name: 'Bulan Penasaran (Face Rig)' },
    ),
    sceneKit: { kitId: 'kawaii/space-pastel' },
    ambient: [{ preset: 'particles-stars', intensity: 0.5 }, { preset: 'clouds-drift', intensity: 0.4 }],
  },
  {
    ...buildRecipeScene(
      'big-number',
      {
        value: 384400,
        unit: 'km',
        context: 'Jarak bulan yang ==super== jauh dari Bumi',
        hero: { libraryId: 'kawaii/earth' },
      },
      ctx(150),
      { id: 'kaw-g2', storyboardId: 'sb-kaw-2', name: 'Angka Besar Jarak Bulan' },
    ),
    ambient: [{ preset: 'particles-dust', intensity: 0.4 }, { preset: 'particles-stars', intensity: 0.45 }],
  },
  {
    ...buildRecipeScene(
      'hero-landscape-title',
      {
        title: 'Benda Dekat ==Cepat== Lewat',
        subtitle: 'Pohon di pinggir jalan langsung tertinggal',
        hero: { libraryId: 'kawaii/leaf-sprout' },
        farLayer: { libraryId: 'kawaii/hill-meadow' },
        ornament: { libraryId: 'kawaii/label-tag' },
      },
      ctx(150),
      { id: 'kaw-g3', storyboardId: 'sb-kaw-3', name: 'Paralaks Pohon Dekat' },
    ),
    sceneKit: { kitId: 'kawaii/hill-meadow' },
    ambient: [{ preset: 'clouds-drift', intensity: 0.5 }, { preset: 'particles-dust', intensity: 0.4 }],
  },
  {
    ...buildRecipeScene(
      'versus-compare',
      {
        title: 'Dekat ==vs== Jauh Saat Jalan',
        left: { label: 'Sudut cepat berubah', hero: { libraryId: 'kawaii/camera-mini' } },
        right: { label: 'Sudut nyaris tetap', hero: { libraryId: 'kawaii/moon' } },
      },
      ctx(150),
      { id: 'kaw-g4', storyboardId: 'sb-kaw-4', name: 'Perbandingan Sudut Pandang' },
    ),
    ambient: [{ preset: 'particles-dust', intensity: 0.45 }, { preset: 'clouds-drift', intensity: 0.35 }],
  },
  {
    ...buildRecipeScene(
      'object-spotlight',
      {
        title: 'Amati ==Bulan== Dari Jendela',
        hero: { libraryId: 'kawaii/telescope' },
        callouts: ['Sudut pandang tetap kecil', 'Otak mengira ia ikut', 'Efek paralaks astronomi'],
        backdrop: { libraryId: 'kawaii/planet-ring' },
      },
      ctx(150),
      { id: 'kaw-g5', storyboardId: 'sb-kaw-5', name: 'Bedah Objek Paralaks' },
    ),
    ambient: [{ preset: 'particles-stars', intensity: 0.45 }, { preset: 'particles-dust', intensity: 0.4 }],
  },
  {
    ...buildRecipeScene(
      'outro-cta',
      {
        cta: 'Langit Selalu Punya ==Cerita== Seru!',
        hero: { libraryId: 'kawaii/rocket' },
        logo: { libraryId: 'kawaii/sparkle-burst' },
      },
      ctx(150),
      { id: 'kaw-g6', storyboardId: 'sb-kaw-6', name: 'Penutup Kawaii Explainer' },
    ),
    ambient: [{ preset: 'particles-stars', intensity: 0.5 }, { preset: 'clouds-drift', intensity: 0.45 }],
  },
];
