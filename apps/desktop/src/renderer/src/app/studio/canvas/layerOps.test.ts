import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { createEmptyProject, type ProjectDocumentData, type SceneElementData } from '@gerak/scene-spec';
import { locate, moveElement } from './elementOps';
import { renameElement, reorderElement, setHidden, setLocked } from './layerOps';

const text = (id: string, over: Partial<SceneElementData> = {}): SceneElementData =>
  ({ id, name: `El ${id}`, type: 'text', from: 0, transform: { x: 0, y: 0 }, text: id, style: { font: '$display', size: 80, weight: 700, color: '$text', align: 'center' }, ...over }) as SceneElementData;

function doc(): ProjectDocumentData {
  const d = createEmptyProject({ title: 'T', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  const group = { id: 'g', name: 'Grup', type: 'group', from: 0, transform: { x: 0, y: 0 }, children: [text('c1'), text('c2')] } as unknown as SceneElementData;
  d.scenes = [{ id: 's1', storyboardId: 'sb1', name: 'A', recipe: 'object-spotlight', durationInFrames: 90, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [], elements: [text('a'), group, text('b')] }];
  return d;
}
const run = (fn: (d: ProjectDocumentData) => unknown) => produce(doc(), (d) => void fn(d));
const ids = (d: ProjectDocumentData) => d.scenes[0]!.elements.map((e) => e.id);

describe('locate', () => {
  it('menemukan elemen tingkat atas dan anak grup', () => {
    const d = doc();
    expect(locate(d, 's1', 'b')).toMatchObject({ index: 2 });
    expect(locate(d, 's1', 'c2')).toMatchObject({ index: 1 });
    expect(locate(d, 's1', 'zzz')).toBeUndefined();
    expect(locate(d, 'sx', 'a')).toBeUndefined();
  });
  it('operasi kanvas kini juga berlaku untuk anak grup', () => {
    const next = run((d) => moveElement(d, 's1', 'c1', 5, 0));
    expect(locate(next, 's1', 'c1')!.element.transform.x).toBe(5);
  });
});

describe('renameElement', () => {
  it('memangkas spasi, menolak kosong dan nama sama', () => {
    expect(locate(run((d) => renameElement(d, 's1', 'a', '  Judul besar  ')), 's1', 'a')!.element.name).toBe('Judul besar');
    const d = doc();
    expect(renameElement(d, 's1', 'a', '   ')).toBe(false);
    expect(renameElement(d, 's1', 'a', 'El a')).toBe(false);
    expect(renameElement(d, 's1', 'x', 'Baru')).toBe(false);
  });
  it('dipotong 80 karakter', () => {
    expect(locate(run((d) => renameElement(d, 's1', 'a', 'x'.repeat(200))), 's1', 'a')!.element.name).toHaveLength(80);
  });
});

describe('hidden / locked', () => {
  it('menyalakan dan mematikan tanpa meninggalkan properti false', () => {
    const hidden = run((d) => setHidden(d, 's1', 'a', true));
    expect(locate(hidden, 's1', 'a')!.element.hidden).toBe(true);
    const back = produce(hidden, (d) => void setHidden(d, 's1', 'a', false));
    expect('hidden' in locate(back, 's1', 'a')!.element).toBe(false);
    const locked = run((d) => setLocked(d, 's1', 'c1', true));
    expect(locate(locked, 's1', 'c1')!.element.locked).toBe(true);
  });
  it('tanpa perubahan → false', () => {
    const d = doc();
    expect(setHidden(d, 's1', 'a', false)).toBe(false);
    expect(setLocked(d, 's1', 'a', false)).toBe(false);
    expect(setHidden(d, 's1', 'x', true)).toBe(false);
  });
});

describe('reorderElement (z-order)', () => {
  it('+1 ke depan, −1 ke belakang, berhenti di ujung', () => {
    expect(ids(run((d) => reorderElement(d, 's1', 'a', 1)))).toEqual(['g', 'a', 'b']);
    expect(ids(run((d) => reorderElement(d, 's1', 'b', -1)))).toEqual(['a', 'b', 'g']);
    const d = doc();
    expect(reorderElement(d, 's1', 'a', -1)).toBe(false);
    expect(reorderElement(d, 's1', 'b', 1)).toBe(false);
  });
  it('hanya di antara saudara: anak grup tidak keluar dari grupnya', () => {
    const next = run((d) => reorderElement(d, 's1', 'c1', 1));
    const group = next.scenes[0]!.elements[1] as unknown as { children: { id: string }[] };
    expect(group.children.map((c) => c.id)).toEqual(['c2', 'c1']);
    expect(ids(next)).toEqual(['a', 'g', 'b']);
    expect(reorderElement(doc(), 's1', 'c2', 1)).toBe(false);
  });
});
