import { describe, expect, it } from 'vitest';
import { ChatEditResult } from '@gerak/ipc-contract';
import { createEmptyProject, type PatchOp, type ProjectDocumentData, type SceneElementData } from '@gerak/scene-spec';
import { applyChatPatch, parseEditResult, revealTarget, suggestionsFor, targetOf, toTurns, undoChatChange } from './chatLogic';

function doc(): ProjectDocumentData {
  const d = createEmptyProject({ title: 'T', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.storyboard = [{ id: 'sb1', order: 0, title: 'K', narration: 'n', onScreenText: 't', visualIntent: 'v', targetDurationSec: 5, status: 'ready' }];
  d.scenes = [{ id: 's1', storyboardId: 'sb1', name: 'Pembuka', recipe: 'object-spotlight', durationInFrames: 150, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [], elements: [{ id: 'judul', name: 'Judul', type: 'text', from: 0, transform: { x: 0, y: 0 }, text: 'Halo', style: { font: '$display', size: 110, weight: 700, color: '$ink', align: 'center' } } as SceneElementData] }];
  return d;
}
const size = (v: number): PatchOp => ({ op: 'replace', path: '/scenes/@s1/elements/@judul/style/size', value: v });
const sizeOf = (d: ProjectDocumentData) => (d.scenes[0]!.elements[0] as { style: { size: number } }).style.size;

describe('targetOf / revealTarget', () => {
  it('mengurai adegan dan elemen dari path berbasis ID', () => {
    expect(targetOf('/scenes/@s1/elements/@judul/style/size')).toEqual({ sceneId: 's1', elementId: 'judul' });
    expect(targetOf('/scenes/@s1/background/color')).toEqual({ sceneId: 's1' });
    expect(targetOf('/meta/title')).toBeUndefined();
    expect(revealTarget([{ op: 'replace', path: '/meta/title', value: 'x' }, size(1)])).toEqual({ sceneId: 's1', elementId: 'judul' });
  });
});

describe('applyChatPatch / undoChatChange', () => {
  it('menerapkan patch, merangkum nama sasaran, dan inverse membatalkan TEPAT perubahan itu', () => {
    const r = applyChatPatch(doc(), [size(140)]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(sizeOf(r.doc)).toBe(140);
    expect(r.change).toMatchObject({ count: 1, targetName: 'Judul', target: { sceneId: 's1', elementId: 'judul' }, undone: false });
    const undone = undoChatChange(r.doc, r.change);
    expect(undone.ok && sizeOf(undone.doc)).toBe(110);
  });
  it('batalkan tetap tepat walau ada edit LAIN sesudahnya', () => {
    const r = applyChatPatch(doc(), [size(140)]);
    if (!r.ok) throw new Error('gagal');
    const edited = structuredClone(r.doc);
    edited.meta.title = 'Diubah pengguna';
    const undone = undoChatChange(edited, r.change);
    expect(undone.ok).toBe(true);
    if (undone.ok) {
      expect(sizeOf(undone.doc)).toBe(110);
      expect(undone.doc.meta.title).toBe('Diubah pengguna');
    }
  });
  it('patch yang tak bisa diterapkan (elemen sudah dihapus) → gagal tanpa menyentuh dokumen', () => {
    const d = doc();
    d.scenes[0]!.elements = [];
    const r = applyChatPatch(d, [size(140)]);
    expect(r).toMatchObject({ ok: false });
    expect(d.scenes[0]!.elements).toEqual([]);
  });
  it('batalkan gagal bila elemennya sudah tak ada', () => {
    const r = applyChatPatch(doc(), [size(140)]);
    if (!r.ok) throw new Error('gagal');
    const gone = structuredClone(r.doc);
    gone.scenes[0]!.elements = [];
    expect(undoChatChange(gone, r.change)).toMatchObject({ ok: false });
  });
});

describe('saran, riwayat, dan payload', () => {
  it('saran kontekstual berbeda untuk ada/tanpa elemen terpilih', () => {
    expect(suggestionsFor(false)).toEqual(['faster', 'background', 'captions']);
    expect(suggestionsFor(true)).toEqual(['bigger', 'bouncier', 'icon']);
  });
  it('riwayat untuk model membuang pesan galat/kosong dan memotong panjang', () => {
    const turns = toTurns([
      { id: '1', role: 'user', text: 'halo' },
      { id: '2', role: 'assistant', text: '', errorKey: 'x' },
      { id: '3', role: 'assistant', text: 'a'.repeat(3000) },
      { id: '4', role: 'assistant', text: '   ' },
    ]);
    expect(turns).toHaveLength(2);
    expect(turns[1]!.text).toHaveLength(2000);
  });
  it('payload hasil divalidasi skema; bentuk liar ditolak', () => {
    expect(parseEditResult({ kind: 'edit', reply: 'ok', scope: 'element', patch: [{ op: 'replace', path: '/a', value: 1 }], repaired: false }, ChatEditResult)).toBeDefined();
    expect(parseEditResult({ kind: 'edit', reply: 'ok' }, ChatEditResult)).toBeUndefined();
    expect(parseEditResult(undefined, ChatEditResult)).toBeUndefined();
  });
});
