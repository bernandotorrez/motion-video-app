import { describe, expect, it } from 'vitest';
import { createEmptyProject, validateDocument, type ProjectDocumentData } from '@gerak/scene-spec';
import { docHasCodeElements, stripCodeElements } from './stripCode';

function docWithCode(): ProjectDocumentData {
  const d = createEmptyProject({ title: 't', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.storyboard = [{ id: 'sb1', order: 0, title: 'x', narration: '', visualIntent: 'x', targetDurationSec: 4, status: 'ready' }];
  d.scenes = [{
    id: 's1', storyboardId: 'sb1', name: 'A', recipe: 'object-spotlight', durationInFrames: 60, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [],
    elements: [
      { id: 'k', name: 'Kode', type: 'code', from: 5, duration: 40, depth: 0.2, mode: 'svg', source: 'return "";', a11yLabel: 'x', transform: { x: 10, y: 20, width: 300, height: 100 } },
      { id: 'g', name: 'Grup', type: 'group', from: 0, transform: { x: 0, y: 0 }, children: [{ id: 'k2', name: 'Kode 2', type: 'code', from: 0, mode: 'canvas', source: 'return;', a11yLabel: 'y', transform: { x: 0, y: 0, width: 50, height: 50 } }] },
    ] as never,
  }];
  return d;
}

describe('stripCodeElements', () => {
  it('elemen code (termasuk di grup) → shape transparan dengan id/nama/posisi/waktu sama; dokumen tetap valid', () => {
    const d = docWithCode();
    expect(docHasCodeElements(d)).toBe(true);
    const out = stripCodeElements(d);
    expect(docHasCodeElements(out)).toBe(false);
    const k = out.scenes[0]!.elements[0]!;
    expect(k).toMatchObject({ id: 'k', name: 'Kode', type: 'shape', from: 5, duration: 40, transform: { x: 10, y: 20, width: 300, height: 100 } });
    expect(validateDocument(out).ok).toBe(true);
    expect(docHasCodeElements(d)).toBe(true); // masukan tidak diubah
  });
});
