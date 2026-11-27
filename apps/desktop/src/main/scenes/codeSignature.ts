import type { ProjectDocumentData, SceneElementData } from '@gerak/scene-spec';

/** Isi semua elemen code (id → mode/source/props); dua dokumen dengan nilai sama = tidak ada perubahan pada kode. */
export const codeSignature = (doc: ProjectDocumentData): string => {
  const out: Record<string, unknown> = {};
  const visit = (els: readonly SceneElementData[]) => {
    for (const e of els) {
      if (e.type === 'code') out[e.id] = { mode: e.mode, source: e.source, props: e.props ?? [] };
      else if (e.type === 'group') visit(e.children);
    }
  };
  doc.scenes.forEach((sc) => visit(sc.elements));
  return JSON.stringify(out);
};
