import type { ProjectDocumentData } from '@gerak/scene-spec';
import { locate } from './elementOps';

type Draft = ProjectDocumentData;

export function renameElement(doc: Draft, sceneId: string, elementId: string, name: string): boolean {
  const hit = locate(doc, sceneId, elementId);
  const next = name.trim().slice(0, 80);
  if (!hit || next.length === 0 || next === hit.element.name) return false;
  hit.element.name = next;
  return true;
}

export function setHidden(doc: Draft, sceneId: string, elementId: string, hidden: boolean): boolean {
  const hit = locate(doc, sceneId, elementId);
  if (!hit || (hit.element.hidden === true) === hidden) return false;
  if (hidden) hit.element.hidden = true;
  else delete hit.element.hidden;
  return true;
}

export function setLocked(doc: Draft, sceneId: string, elementId: string, locked: boolean): boolean {
  const hit = locate(doc, sceneId, elementId);
  if (!hit || (hit.element.locked === true) === locked) return false;
  if (locked) hit.element.locked = true;
  else delete hit.element.locked;
  return true;
}

/** Menggeser z-order di antara saudaranya: `+1` = satu lapis ke depan, `-1` = ke belakang. Berhenti di ujung. */
export function reorderElement(doc: Draft, sceneId: string, elementId: string, delta: -1 | 1): boolean {
  const hit = locate(doc, sceneId, elementId);
  if (!hit) return false;
  const to = hit.index + delta;
  if (to < 0 || to >= hit.siblings.length) return false;
  const [moved] = hit.siblings.splice(hit.index, 1);
  hit.siblings.splice(to, 0, moved!);
  return true;
}
