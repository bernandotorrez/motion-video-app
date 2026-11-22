import { SCENE_DURATION_MAX, type ProjectDocumentData } from '@gerak/scene-spec';

type Draft = ProjectDocumentData;

/** Adegan tidak boleh lebih pendek dari ½ detik: lebih pendek dari itu tak terbaca dan sulit dipilih di timeline. */
export const minSceneFrames = (fps: number): number => Math.max(1, Math.round(fps / 2));

export const clampDuration = (frames: number, fps: number): number => Math.min(SCENE_DURATION_MAX, Math.max(minSceneFrames(fps), Math.round(frames)));

/** Langkah trim lewat keyboard: `[`/`]` = 1 detik, dengan Shift = 0,1 detik (docs/05 §7.1). */
export const trimStepFrames = (fps: number, fine: boolean): number => Math.max(1, Math.round(fine ? fps / 10 : fps));

/**
 * Mengubah durasi adegan. Menyunting durasi = pengguna memilih panjangnya, jadi durasi dikunci agar tidak ditimpa
 * panjang voiceover. Mengembalikan false bila tidak ada yang berubah.
 */
export function trimScene(doc: Draft, sceneId: string, frames: number): boolean {
  const scene = doc.scenes.find((s) => s.id === sceneId);
  if (!scene) return false;
  const next = clampDuration(frames, doc.settings.fps);
  if (next === scene.durationInFrames && scene.durationLocked) return false;
  scene.durationInFrames = next;
  scene.durationLocked = true;
  return true;
}

/** Menggeser adegan satu posisi (−1 = lebih awal). Tak melewati ujung. */
export function moveScene(doc: Draft, sceneId: string, delta: -1 | 1): boolean {
  const from = doc.scenes.findIndex((s) => s.id === sceneId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= doc.scenes.length) return false;
  const [scene] = doc.scenes.splice(from, 1);
  doc.scenes.splice(to, 0, scene!);
  return true;
}

/** Menghapus adegan; kartu storyboard asalnya kembali "draft" supaya bisa dianimasikan ulang. */
export function removeScene(doc: Draft, sceneId: string): boolean {
  const index = doc.scenes.findIndex((s) => s.id === sceneId);
  if (index < 0) return false;
  const [removed] = doc.scenes.splice(index, 1);
  const card = doc.storyboard.find((c) => c.id === removed!.storyboardId);
  if (card) card.status = 'draft';
  return true;
}
