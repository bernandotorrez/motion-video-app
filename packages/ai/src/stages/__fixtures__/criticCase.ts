import { createEmptyProject, type ProjectDocumentData, type SceneData } from '@gerak/scene-spec';
import { kidsCartoon } from '../../prompts/__fixtures__/kidsCartoon';
import type { CriticOutputData } from '../critic';

/** PNG 1×1 piksel transparan untuk fixture replay deterministik. */
export const TINY_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

export function makeWeakProject(): ProjectDocumentData {
  const doc = createEmptyProject({
    id: 'critic-case',
    title: 'Adegan Lemah',
    brief: 'Kenapa langit biru',
    aspect: '9:16',
    themeId: 'kids-cartoon',
    seed: 1,
    now: new Date('2026-11-22T00:00:00Z'),
  });
  const s1: SceneData = {
    id: 's1',
    storyboardId: 'sb1',
    name: 'Adegan Pembuka',
    recipe: 'hero-landscape-title',
    durationInFrames: 150,
    durationLocked: false,
    background: { kind: 'solid', color: '$bg' },
    ambient: [],
    elements: [
      {
        id: 'title',
        name: 'Judul',
        type: 'text',
        from: 0,
        transform: { x: 0, y: -320 },
        text: 'Kenapa Langit ==Biru==?',
        style: { font: '$display', size: 60, weight: 700, color: '$ink', align: 'center' },
      },
    ],
  };
  const s2: SceneData = {
    ...s1,
    id: 's2',
    storyboardId: 'sb2',
    name: 'Adegan Kedua',
    ambient: [{ preset: 'particles-stars', intensity: 0.4 }],
  };
  doc.storyboard = [
    { id: 'sb1', order: 0, title: 'Satu', narration: 'Kenapa langit berwarna biru?', visualIntent: 'langit', targetDurationSec: 5, status: 'ready' },
    { id: 'sb2', order: 1, title: 'Dua', narration: 'Karena cahaya terpencar.', visualIntent: 'matahari', targetDurationSec: 5, status: 'ready' },
  ];
  doc.scenes = [s1, s2];
  return doc;
}

export const CRITIC_THEME = kidsCartoon;

export const CRITIC_WEAK_IMPROVE: CriticOutputData = {
  scores: { composition: 3, depth: 2, readability: 3, themeFit: 4, polish: 2 },
  reasons: {
    composition: 'Adegan terlalu kosong di area tengah.',
    depth: 'Hanya ada 1 layer teks; belum ada lapisan jauh/tengah.',
    readability: 'Judul agak kecil di kanvas 9:16.',
    themeFit: 'Palet tema sudah sesuai.',
    polish: 'Belum ada gerak ambient untuk menjaga kanvas tetap hidup.',
  },
  verdict: 'improve',
  issues: ['tambah lapisan ambient partikel lembut', 'perbesar ukuran judul utama'],
  patch: [
    {
      op: 'add',
      path: '/scenes/@s1/ambient/-',
      valueJson: JSON.stringify({ preset: 'particles-stars', intensity: 0.4 }),
    },
    {
      op: 'add',
      path: '/scenes/@s1/elements/-',
      valueJson: JSON.stringify({
        id: 'bg-glow',
        name: 'Lapisan Latar',
        type: 'shape',
        from: 0,
        depth: 0.85,
        transform: { x: 0, y: 120, width: 520, height: 520, opacity: 0.5 },
        shape: 'circle',
        fill: '$surface',
      }),
    },
    { op: 'replace', path: '/scenes/@s1/elements/@title/style/size', valueJson: '96' },
  ],
};

export const CRITIC_PASS: CriticOutputData = {
  scores: { composition: 4, depth: 4, readability: 5, themeFit: 4, polish: 4 },
  reasons: {
    composition: 'Titik fokus dan hierarki teks seimbang.',
    depth: 'Tiga lapisan kedalaman terlihat jelas.',
    readability: 'Judul kontras dan mudah dibaca.',
    themeFit: 'Warna dan nuansa cocok dengan tema.',
    polish: 'Gerak ambient lembut tanpa mengganggu teks.',
  },
  verdict: 'pass',
  issues: [],
  patch: [],
};

export const CRITIC_LOWER_SCORE: CriticOutputData = {
  scores: { composition: 2, depth: 2, readability: 2, themeFit: 3, polish: 2 },
  reasons: {
    composition: 'Tambahan elemen justru menutupi judul.',
    depth: 'Kontras antar layer berkurang.',
    readability: 'Judul jadi sulit dibaca.',
    themeFit: 'Masih selaras tema.',
    polish: 'Terlihat menumpuk.',
  },
  verdict: 'improve',
  issues: ['kembali ke komposisi semula'],
  patch: [],
};
