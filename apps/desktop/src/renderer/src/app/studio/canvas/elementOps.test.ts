import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { createEmptyProject, type ProjectDocumentData, type SceneElementData } from '@gerak/scene-spec';
import { moveElement, rotateElement, scaleElement, setElementText } from './elementOps';

const text = (id: string, over: Partial<SceneElementData> = {}): SceneElementData =>
  ({ id, name: id, type: 'text', from: 0, transform: { x: 10, y: 20 }, text: 'Halo', style: { font: '$display', size: 80, weight: 700, color: '$text', align: 'center' }, ...over }) as SceneElementData;

function doc(): ProjectDocumentData {
  const d = createEmptyProject({ title: 'T', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.scenes = [{ id: 's1', storyboardId: 'sb1', name: 'A', recipe: 'object-spotlight', durationInFrames: 90, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [], elements: [text('judul'), text('kunci', { locked: true })] }];
  return d;
}
const run = (fn: (d: ProjectDocumentData) => unknown) => produce(doc(), (d) => void fn(d));
const el = (d: ProjectDocumentData, id = 'judul') => d.scenes[0]!.elements.find((e) => e.id === id)!;

describe('moveElement', () => {
  it('menggeser x/y relatif dan membulatkan', () => {
    expect(el(run((d) => moveElement(d, 's1', 'judul', 5, -3.456))).transform).toMatchObject({ x: 15, y: 16.54 });
  });
  it('dijepit pada batas koordinat', () => {
    expect(el(run((d) => moveElement(d, 's1', 'judul', 99999, -99999))).transform).toMatchObject({ x: 5000, y: -5000 });
  });
  it('terkunci, tak dikenal, atau tanpa perubahan → false', () => {
    const d = doc();
    expect(moveElement(d, 's1', 'kunci', 5, 5)).toBe(false);
    expect(moveElement(d, 's1', 'x', 5, 5)).toBe(false);
    expect(moveElement(d, 'sx', 'judul', 5, 5)).toBe(false);
    expect(moveElement(d, 's1', 'judul', 0, 0)).toBe(false);
  });
});

describe('scaleElement', () => {
  it('mengalikan skala (default 1) dan menjepit', () => {
    expect(el(run((d) => scaleElement(d, 's1', 'judul', 2))).transform.scale).toBe(2);
    expect(el(run((d) => { scaleElement(d, 's1', 'judul', 2); scaleElement(d, 's1', 'judul', 1.5); })).transform.scale).toBe(3);
    expect(el(run((d) => scaleElement(d, 's1', 'judul', 1e-9))).transform.scale).toBe(0.05);
    expect(el(run((d) => scaleElement(d, 's1', 'judul', 1e9))).transform.scale).toBe(20);
  });
  it('faktor tak valid atau terkunci → false', () => {
    const d = doc();
    expect(scaleElement(d, 's1', 'judul', 0)).toBe(false);
    expect(scaleElement(d, 's1', 'judul', Number.NaN)).toBe(false);
    expect(scaleElement(d, 's1', 'kunci', 2)).toBe(false);
  });
});

describe('rotateElement', () => {
  it('relatif dan dinormalkan ke (−180, 180]', () => {
    expect(el(run((d) => rotateElement(d, 's1', 'judul', 15))).transform.rotation).toBe(15);
    expect(el(run((d) => rotateElement(d, 's1', 'judul', 190))).transform.rotation).toBe(-170);
    expect(el(run((d) => rotateElement(d, 's1', 'judul', -180))).transform.rotation).toBe(180);
    expect(el(run((d) => { rotateElement(d, 's1', 'judul', 350); rotateElement(d, 's1', 'judul', 20); })).transform.rotation).toBe(10);
  });
  it('360° = tidak berubah → false', () => {
    expect(rotateElement(doc(), 's1', 'judul', 360)).toBe(false);
  });
});

describe('setElementText', () => {
  it('mengganti teks; kosong/spasi saja ditolak; tipe lain ditolak', () => {
    expect((el(run((d) => setElementText(d, 's1', 'judul', 'Baru'))) as { text: string }).text).toBe('Baru');
    const d = doc();
    expect(setElementText(d, 's1', 'judul', '   ')).toBe(false);
    expect(setElementText(d, 's1', 'judul', '')).toBe(false);
    expect(setElementText(d, 's1', 'judul', 'Halo')).toBe(false);
    expect(setElementText(d, 's1', 'kunci', 'x')).toBe(false);
  });
  it('dipotong 2000 karakter', () => {
    expect((el(run((d) => setElementText(d, 's1', 'judul', 'a'.repeat(3000)))) as { text: string }).text).toHaveLength(2000);
  });
});
