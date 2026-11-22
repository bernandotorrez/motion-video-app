import type { ProjectDocumentData, SceneElementData } from '@gerak/scene-spec';

type Draft = ProjectDocumentData;

export const SCALE_MIN = 0.05;
export const SCALE_MAX = 20;
const COORD_LIMIT = 5000;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (n: number, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits;

export interface Located {
  element: SceneElementData;
  /** Daftar saudara tempat elemen berada (adegan atau anak grup). Indeks lebih besar = lebih depan. */
  siblings: SceneElementData[];
  index: number;
}

/** Mencari elemen di adegan, termasuk anak grup (rekursif). */
export function locate(doc: Draft, sceneId: string, elementId: string): Located | undefined {
  const walk = (list: SceneElementData[]): Located | undefined => {
    for (let index = 0; index < list.length; index += 1) {
      const element = list[index]!;
      if (element.id === elementId) return { element, siblings: list, index };
      if (element.type === 'group') {
        const hit = walk(element.children);
        if (hit) return hit;
      }
    }
    return undefined;
  };
  const scene = doc.scenes.find((s) => s.id === sceneId);
  return scene ? walk(scene.elements) : undefined;
}

const find = (doc: Draft, sceneId: string, elementId: string): SceneElementData | undefined => locate(doc, sceneId, elementId)?.element;

/** Elemen terkunci tidak dapat diubah dari kanvas. */
const editable = (el: SceneElementData | undefined): el is SceneElementData => el !== undefined && el.locked !== true;

export function moveElement(doc: Draft, sceneId: string, elementId: string, dx: number, dy: number): boolean {
  const el = find(doc, sceneId, elementId);
  if (!editable(el)) return false;
  const x = round(clamp(el.transform.x + dx, -COORD_LIMIT, COORD_LIMIT));
  const y = round(clamp(el.transform.y + dy, -COORD_LIMIT, COORD_LIMIT));
  if (x === el.transform.x && y === el.transform.y) return false;
  el.transform.x = x;
  el.transform.y = y;
  return true;
}

/** `factor` mengalikan skala sekarang (1 jika belum diatur). */
export function scaleElement(doc: Draft, sceneId: string, elementId: string, factor: number): boolean {
  const el = find(doc, sceneId, elementId);
  if (!editable(el) || !Number.isFinite(factor) || factor <= 0) return false;
  const current = el.transform.scale ?? 1;
  const next = round(clamp(current * factor, SCALE_MIN, SCALE_MAX), 3);
  if (next === current) return false;
  el.transform.scale = next;
  return true;
}

/** Putar relatif dalam derajat; hasil dinormalkan ke (−180, 180]. */
export function rotateElement(doc: Draft, sceneId: string, elementId: string, deltaDeg: number): boolean {
  const el = find(doc, sceneId, elementId);
  if (!editable(el) || !Number.isFinite(deltaDeg)) return false;
  const raw = (el.transform.rotation ?? 0) + deltaDeg;
  let next = round(((((raw + 180) % 360) + 360) % 360) - 180, 2);
  if (next === -180) next = 180;
  if (next === (el.transform.rotation ?? 0)) return false;
  el.transform.rotation = next;
  return true;
}

/** Teks tidak boleh kosong (skema: min 1) dan maksimal 2000 karakter. Mengembalikan false bila ditolak/tidak berubah. */
export function setElementText(doc: Draft, sceneId: string, elementId: string, text: string): boolean {
  const el = find(doc, sceneId, elementId);
  if (!editable(el) || el.type !== 'text') return false;
  const next = text.slice(0, 2000);
  if (next.trim().length === 0 || next === el.text) return false;
  el.text = next;
  return true;
}
