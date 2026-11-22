import { kidsCartoon } from '../../prompts/__fixtures__/kidsCartoon';
import type { SegmentInput, SegmentOutputData } from '../segment';

/** Naskah ±120 kata, 11 kalimat (dua paragraf). Fixture sintetis di tests/fixtures/ai/anthropic/segment. */
export const SEGMENT_SCRIPT = [
  'Setiap pagi, matahari terbit dan membawa cahaya hangat ke seluruh desa nelayan di tepi laut.',
  'Pak Budi bangun lebih awal untuk menyiapkan perahu kecilnya.',
  'Ia memeriksa jaring, mesin, dan bekal air minum dengan teliti.',
  'Anak-anak desa berlari ke pantai sambil tertawa riang.',
  'Mereka suka melihat perahu-perahu berangkat satu per satu.',
  'Ombak kecil menyapa dan burung camar terbang berputar di atas kepala mereka.',
  '',
  'Di tengah laut, Pak Budi menebar jaring dengan sabar.',
  'Ia tahu bahwa laut memberi rezeki bagi orang yang menjaganya.',
  'Karena itu, ia hanya mengambil ikan secukupnya.',
  'Menjelang siang, perahunya pulang membawa hasil yang cukup untuk semua orang.',
  'Warga desa bersyukur dan makan bersama di bawah pohon kelapa yang rindang.',
].join('\n');

export const SEGMENT_INPUT: SegmentInput = {
  script: SEGMENT_SCRIPT,
  canvas: { width: 1080, height: 1920, fps: 30, aspect: '9:16' },
  audience: 'anak SD',
  language: 'id',
  theme: kidsCartoon,
};

/** 11 kalimat → 6 adegan (5 × 2 kalimat + 1). */
export const SEGMENT_RESPONSE: SegmentOutputData = {
  title: 'Pagi di Desa Nelayan',
  logline: 'Sehari bersama Pak Budi, nelayan yang menjaga laut.',
  musicMood: 'warm',
  voiceStyle: 'gentle storyteller',
  scenes: [
    { title: 'Pagi tiba', firstSentence: 1, lastSentence: 2, onScreenText: 'Pagi di desa', visualIntent: 'Sun rises over a small fishing village, Pak Budi waves beside his little boat.', layoutHint: 'title' },
    { title: 'Persiapan', firstSentence: 3, lastSentence: 4, onScreenText: 'Siap melaut', visualIntent: 'Close look at nets, engine and a water bottle being checked, kids run along the beach.', layoutHint: 'split' },
    { title: 'Di pantai', firstSentence: 5, lastSentence: 6, onScreenText: 'Perahu berangkat', visualIntent: 'Boats leave the shore one by one, waves wiggle and seagulls circle.', layoutHint: 'fullscreen-visual' },
    { title: 'Menebar jaring', firstSentence: 7, lastSentence: 8, onScreenText: 'Sabar menebar jaring', visualIntent: 'Pak Budi on the boat spreads a net over calm sea.', layoutHint: 'character' },
    { title: 'Secukupnya', firstSentence: 9, lastSentence: 10, onScreenText: 'Ambil secukupnya', visualIntent: 'A few fish jump into a basket, the sea sparkles around the boat.', layoutHint: 'quote' },
    { title: 'Makan bersama', firstSentence: 11, lastSentence: 11, onScreenText: 'Makan bersama', visualIntent: 'Villagers share food under a coconut tree, boat resting on the shore.', layoutHint: 'list' },
  ],
};
