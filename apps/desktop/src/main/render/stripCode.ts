import type { ProjectDocumentData, SceneElementData } from '@gerak/scene-spec';

const anyCode = (els: readonly SceneElementData[]): boolean => els.some((e) => e.type === 'code' || (e.type === 'group' && anyCode(e.children)));
export const docHasCodeElements = (doc: Pick<ProjectDocumentData, 'scenes'>): boolean => doc.scenes.some((s) => anyCode(s.elements));

/** Elemen code → kotak transparan dengan id/nama/posisi/waktu yang sama (ekspor tanpa kode untuk pengguna Gratis). */
function strip(el: SceneElementData): SceneElementData {
  if (el.type === 'group') return { ...el, children: el.children.map(strip) };
  if (el.type !== 'code') return el;
  const { id, name, from, duration, transform, depth, enter, exit } = el;
  return {
    id, name, from, transform: { ...transform, opacity: 0 }, type: 'shape', shape: 'rect', fill: '#000000',
    ...(duration !== undefined ? { duration } : {}), ...(depth !== undefined ? { depth } : {}),
    ...(enter ? { enter } : {}), ...(exit ? { exit } : {}),
  };
}

export function stripCodeElements(doc: ProjectDocumentData): ProjectDocumentData {
  return { ...doc, scenes: doc.scenes.map((s) => ({ ...s, elements: s.elements.map(strip) })) };
}
