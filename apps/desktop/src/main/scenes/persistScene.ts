import type { AssetRefData, ProjectDocumentData, SceneData, StoryboardSceneData } from '@gerak/scene-spec';

/** Menyisipkan/mengganti adegan menurut urutan storyboard (adegan tanpa storyboard tetap di tempatnya). */
export function upsertScene(doc: ProjectDocumentData, scene: SceneData): void {
  const existing = doc.scenes.findIndex((s) => s.storyboardId === scene.storyboardId);
  if (existing >= 0) {
    doc.scenes[existing] = scene;
    return;
  }
  const order = (storyboardId: string) => doc.storyboard.find((s) => s.id === storyboardId)?.order ?? Number.MAX_SAFE_INTEGER;
  const mine = order(scene.storyboardId);
  const at = doc.scenes.findIndex((s) => order(s.storyboardId) > mine);
  if (at < 0) doc.scenes.push(scene);
  else doc.scenes.splice(at, 0, scene);
}

export interface ApplySceneOptions {
  assets: readonly AssetRefData[];
  status: 'ready' | 'error';
  /** Entri storyboard baru, atau kolom baru untuk entri yang sudah ada (`order` entri lama dipertahankan). */
  storyboard?: StoryboardSceneData;
  /** Hanya untuk adegan BARU: indeks sisip (dijepit); `order` storyboard dinomori ulang mengikuti urutan adegan. */
  position?: number;
}

/**
 * Bagian murni dari penyimpanan adegan (dipakai pipeline AI dan alat MCP): mengubah `doc` (salinan segar dari disk).
 * Menambah/menyegarkan storyboard, menyisipkan adegan, menautkan ulang voiceover, menggabungkan aset, mengisi status.
 */
export function applySceneToProject(doc: ProjectDocumentData, scene: SceneData, opts: ApplySceneOptions): void {
  const isNew = !doc.scenes.some((s) => s.storyboardId === scene.storyboardId);
  const incoming = opts.storyboard;
  if (incoming) {
    const current = doc.storyboard.find((s) => s.id === incoming.id);
    if (current) Object.assign(current, { ...incoming, order: current.order });
    else doc.storyboard.push({ ...incoming });
  }

  if (isNew && opts.position !== undefined) {
    const at = Math.min(Math.max(Math.trunc(opts.position), 0), doc.scenes.length);
    doc.scenes.splice(at, 0, scene);
    renumberStoryboard(doc);
  } else {
    upsertScene(doc, scene);
  }

  for (const vo of doc.audio.voiceover) {
    if (vo.sceneId === scene.storyboardId) vo.sceneId = scene.id;
  }
  for (const ref of opts.assets) if (!doc.assets.some((a) => a.id === ref.id)) doc.assets.push(ref);
  const sb = doc.storyboard.find((s) => s.id === scene.storyboardId);
  if (sb) sb.status = opts.status;
}

/** `order` storyboard mengikuti urutan adegan (0..n−1); entri tanpa adegan menyusul setelahnya, urutan relatif tetap. */
export function renumberStoryboard(doc: ProjectDocumentData): void {
  const withScene = doc.scenes.map((s) => doc.storyboard.find((x) => x.id === s.storyboardId)).filter((x): x is StoryboardSceneData => x !== undefined);
  const rest = doc.storyboard.filter((x) => !withScene.includes(x)).sort((a, b) => a.order - b.order);
  [...withScene, ...rest].forEach((entry, i) => {
    entry.order = i;
  });
}
