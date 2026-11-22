import { createEmptyProject, type ProjectDocumentData, type SceneData } from '@gerak/scene-spec';
import { getTheme } from '@gerak/themes';
import type { PlanOutputData, StoryboardSceneDraftData } from '../plan';

function toLLMScenePayload(scene: SceneData): Record<string, unknown> {
  const copy = { ...(scene as Record<string, unknown>) };
  delete copy['id'];
  delete copy['storyboardId'];
  delete copy['generatedBy'];
  delete copy['validation'];
  return copy;
}

export const CINE_BRIEF = 'Kisah jalur rempah kerajaan maritim Nusantara';
export const CINE_PLAN_RESPONSE: PlanOutputData = {
  title: 'Jejak Armada Nusantara',
  logline: 'Kisah kapal jong menembus samudra membawa rempah Nusantara.',
  musicMood: 'orchestral-ambient',
  voiceStyle: 'narator dokumenter tenang dan berwibawa',
  scenes: [
    { title: 'Kerajaan Laut', narration: 'Jauh sebelum peta modern digambar, kapal jong Nusantara telah berlayar.', onScreenText: 'Kerajaan yang ==HILANG==', visualIntent: 'Kapal jong melaju di laut malam bercahaya bulan purnama.', layoutHint: 'title', targetDurationSec: 5 },
    { title: 'Armada Jong', narration: 'Layar anyaman ganda sanggup menangkap angin muson dengan tangguh.', onScreenText: 'Armada ==Jong== Nusantara', visualIntent: 'Sorotan detail kapal jong di pelabuhan senja.', layoutHint: 'split', targetDurationSec: 5 },
    { title: 'Jalur Rempah', narration: 'Dari Maluku menuju samudra luas, cengkeh dan pala menghubungkan dunia.', onScreenText: 'Jalur ==Rempah== Dunia', visualIntent: 'Rute pelayaran bergerak di atas peta perkamen kuno.', layoutHint: 'map', targetDurationSec: 5 },
    { title: 'Malam dan Fajar', narration: 'Pelaut membaca bintang di malam hari dan menara suar saat fajar tiba.', onScreenText: 'Malam ==vs== Fajar', visualIntent: 'Perbandingan bulan sabit dengan menara mercusuar.', layoutHint: 'split', targetDurationSec: 5 },
    { title: 'Abad Keemasan', narration: 'Berabad-abad kejayaan maritim tercatat dalam prasasti kuno.', onScreenText: 'Abad ==Keemasan== Maritim', visualIntent: 'Linimasa peristiwa sejarah dari 671 M sampai 990 M.', layoutHint: 'diagram', targetDurationSec: 5 },
    { title: 'Jejak Tetap Hidup', narration: 'Warisan bahari itu masih berdenyut di ombak Nusantara hingga kini.', onScreenText: 'Jejak ==Sriwijaya==', visualIntent: 'Prasasti emas perkamen dengan cap lilin.', layoutHint: 'quote', targetDurationSec: 5 },
  ],
};

export const KAWAII_BRIEF = 'kenapa bulan seperti mengikuti kita';
export const KAWAII_PLAN_RESPONSE: PlanOutputData = {
  title: 'Kenapa Bulan Mengikuti Kita?',
  logline: 'Penjelasan sains paralaks bersama Bulan berwajah ceria.',
  musicMood: 'curious-plucks',
  voiceStyle: 'ramah dan antusias seperti teman belajar sains',
  scenes: [
    { title: 'Bulan Penasaran', narration: 'Pernahkah kamu merasa bulan ikut berjalan menemani kita pulang?', onScreenText: 'Kenapa ==bulan== ikut kita?', visualIntent: 'Bulan pastel berwajah penasaran berkedip dan berbicara di langit malam.', layoutHint: 'character', targetDurationSec: 5 },
    { title: 'Jarak Sangat Jauh', narration: 'Rahasianya ada pada jarak bulan yang luar biasa jauh dari Bumi.', onScreenText: '384400 km', visualIntent: 'Angka besar jarak bumi ke bulan berwajah ceria.', layoutHint: 'stat', targetDurationSec: 5 },
    { title: 'Benda Dekat Cepat Lewat', narration: 'Pohon dan lampu di dekat kita langsung tertinggal saat kendaraan melaju.', onScreenText: 'Benda Dekat ==Cepat== Lewat', visualIntent: 'Bukit pastel dengan tanaman yang bergerak cepat.', layoutHint: 'fullscreen-visual', targetDurationSec: 5 },
    { title: 'Sudut Pandang Berbeda', narration: 'Benda dekat sudutnya cepat bergeser, sedangkan bulan hampir tidak bergeser.', onScreenText: 'Dekat ==vs== Jauh', visualIntent: 'Perbandingan kamera dekat dengan bulan jauh.', layoutHint: 'split', targetDurationSec: 5 },
    { title: 'Efek Paralaks', narration: 'Mata dan otak kita membaca sudut pandang kecil itu seolah bulan mengikuti.', onScreenText: 'Efek ==Paralaks==', visualIntent: 'Teleskop menyoroti bulan dan cincin planet.', layoutHint: 'split', targetDurationSec: 5 },
    { title: 'Rahasia Langit', narration: 'Sekarang kamu tahu rahasia manis di balik bulan malam ini!', onScreenText: 'Langit Punya ==Cerita==!', visualIntent: 'Roket kawaii meluncur bersama kilau bintang.', layoutHint: 'title', targetDurationSec: 5 },
  ],
};

export function goldenProject(themeId: 'cinematic-story' | 'kawaii-explainer' | 'kids-cartoon', brief: string, plan: PlanOutputData, projectId: string): ProjectDocumentData {
  const doc = createEmptyProject({
    id: projectId,
    title: plan.title,
    brief,
    language: 'id',
    audience: themeId === 'kids-cartoon' ? 'anak SD' : 'umum',
    aspect: '9:16',
    themeId,
    seed: 7,
    now: new Date('2026-11-22T00:00:00Z'),
  });
  doc.storyboard = plan.scenes.map((s: StoryboardSceneDraftData, order: number) => ({
    id: `sb${order + 1}`,
    order,
    title: s.title,
    narration: s.narration,
    onScreenText: s.onScreenText,
    visualIntent: s.visualIntent,
    ...(s.layoutHint ? { layoutHint: s.layoutHint } : {}),
    targetDurationSec: s.targetDurationSec,
    status: 'draft' as const,
  }));
  return doc;
}

export function goldenLLMScenes(themeId: 'cinematic-story' | 'kawaii-explainer' | 'kids-cartoon'): Record<string, unknown>[] {
  const theme = getTheme(themeId)!;
  return theme.fewShotScenes.map(toLLMScenePayload);
}
