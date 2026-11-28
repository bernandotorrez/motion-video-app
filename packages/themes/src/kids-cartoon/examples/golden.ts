import type { SceneData, SceneElementData } from '@gerak/scene-spec';
import { buildRecipeScene } from '../../recipes/index';
import { makeContext, type RecipeTheme } from '../../recipes/kit';
import { kidsLook } from '../look';

const KIDS_RECIPE_THEME: RecipeTheme = {
  colors: {
    bg: '#CFEFFF',
    bg2: '#9AD8FF',
    surface: '#FFFFFF',
    ink: '#1E1B4B',
    primary: '#C92A2D',
    accent: '#FFD23F',
    accent2: '#2E9E63',
  },
  motion: { stagger: 4, enterFrames: 18, easing: 'easeOutBack' },
  treatments: { headline: 'chunky-sticker', body: 'label-tag', emphasis: 'poster-shadow' },
  look: kidsLook,
};

const ctx = (frames = 150) => makeContext({ aspect: '9:16', durationInFrames: frames, theme: KIDS_RECIPE_THEME });

/** Mengganti placeholder maskot pada recipe `character-explain` menjadi elemen `character` ber-pose nyata (T-108). */
function mascotScene(
  id: string,
  name: string,
  libraryId: string,
  pose: string,
  expression: 'happy' | 'excited' | 'curious',
  bubble: string,
  propId: string,
): SceneData {
  const base = buildRecipeScene(
    'character-explain',
    { character: { libraryId }, bubble, expression, prop: { libraryId: propId } },
    ctx(150),
    { id, storyboardId: `sb-${id}`, name },
  );
  const elements: SceneElementData[] = base.elements
    .filter((e) => e.id !== 'wajah')
    .map((e) => {
      if (e.id === 'maskot') {
        return {
          id: 'maskot',
          name: 'Maskot',
          type: 'character' as const,
          libraryId,
          pose,
          expression,
          talking: true,
          from: e.from,
          depth: 0.3,
          shadow: { kind: 'drop' as const, opacity: 0.24, blur: 16, offset: [0, 12] as [number, number] },
          transform: { ...e.transform, y: 180, width: 520, height: 610 },
          enter: e.enter,
        };
      }
      if (e.id === 'prop' && e.type === 'illustration' && propId === 'kids/sun-smile') {
        return {
          ...e,
          transform: { ...e.transform, x: 270, y: -60, width: 250, height: 250 },
          partMotion: [
            { part: 'part-rays', preset: 'spin', amplitude: 0, speed: 0.1 },
            { part: 'part-face', preset: 'bob', amplitude: 5, speed: 0.55 },
          ],
        };
      }
      return e;
    });
  return {
    ...base,
    sceneKit: { kitId: 'kids/meadow-park' },
    lighting: { preset: 'day', direction: 320 },
    elements,
    ambient: [{ preset: 'clouds-drift', intensity: 0.5 }, { preset: 'bob', intensity: 0.4, target: 'maskot' }],
  };
}

/** 6 Golden Scenes untuk tema `kids-cartoon` memakai ketiga maskot (`bear`, `cat`, `owl`). */
export const KIDS_GOLDEN_SCENES: readonly SceneData[] = [
  mascotScene('kids-g1', 'Pembuka — Bara Beruang Menyapa', 'kids/mascot-bear', 'wave', 'happy', 'Hai teman, kenapa langit ==biru==?', 'kids/sun-smile'),
  {
    ...buildRecipeScene(
      'hero-landscape-title',
      {
        title: 'Sinar ==Matahari== Penuh Warna',
        subtitle: 'Cahaya putih menyimpan pelangi tersembunyi!',
        hero: { libraryId: 'kids/rainbow' },
        farLayer: { libraryId: 'kids/cloud-puff' },
        ornament: { libraryId: 'kids/star-burst' },
      },
      ctx(150),
      { id: 'kids-g2', storyboardId: 'sb-kids-g2', name: 'Pelangi Cahaya Matahari' },
    ),
    sceneKit: { kitId: 'kids/sunny-bay' },
    ambient: [{ preset: 'clouds-drift', intensity: 0.5 }, { preset: 'particles-stars', intensity: 0.45 }],
  },
  mascotScene('kids-g3', 'Mimi Kucing Menunjuk Cahaya Biru', 'kids/mascot-cat', 'point', 'curious', 'Warna ==biru== memantul paling banyak!', 'kids/sailboat'),
  {
    ...buildRecipeScene(
      'list-cards',
      {
        title: 'Tiga Hal ==Seru== di Langit',
        items: [
          { title: 'Sinar kuning hangat', hero: { libraryId: 'kids/sun-smile' } },
          { title: 'Awan putih lembut', hero: { libraryId: 'kids/cloud-puff' } },
          { title: 'Angin meniup layangan', hero: { libraryId: 'kids/kite' } },
        ],
      },
      ctx(150),
      { id: 'kids-g4', storyboardId: 'sb-kids-g4', name: 'Daftar Unsur Langit' },
    ),
    ambient: [{ preset: 'clouds-drift', intensity: 0.45 }, { preset: 'particles-dust', intensity: 0.4 }],
  },
  {
    ...buildRecipeScene(
      'versus-compare',
      {
        title: 'Langit ==Siang== vs Senja Ceria',
        left: { label: 'Biru cerah', hero: { libraryId: 'kids/balloon' } },
        right: { label: 'Kemah berbintang', hero: { libraryId: 'kids/tent' } },
      },
      ctx(150),
      { id: 'kids-g5', storyboardId: 'sb-kids-g5', name: 'Siang vs Malam Berbintang' },
    ),
    ambient: [{ preset: 'clouds-drift', intensity: 0.45 }, { preset: 'particles-stars', intensity: 0.4 }],
  },
  mascotScene('kids-g6', 'Penutup — Oli Merayakan', 'kids/mascot-owl', 'celebrate', 'excited', 'Kamu ==hebat==! Ayo belajar lagi!', 'kids/trophy'),
];
