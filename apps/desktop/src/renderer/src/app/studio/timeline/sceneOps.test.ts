import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { SCENE_DURATION_MAX, createEmptyProject, type ProjectDocumentData } from '@gerak/scene-spec';
import { clampDuration, minSceneFrames, moveScene, removeScene, trimScene, trimStepFrames } from './sceneOps';

function doc(): ProjectDocumentData {
  const d = createEmptyProject({ title: 'T', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.storyboard = [1, 2, 3].map((n) => ({ id: `sb${n}`, order: n - 1, title: `K${n}`, narration: 'n', onScreenText: 't', visualIntent: 'v', targetDurationSec: 5, status: 'ready' as const }));
  d.scenes = [1, 2, 3].map((n) => ({ id: `a${n}`, storyboardId: `sb${n}`, name: `Adegan ${n}`, recipe: 'object-spotlight' as const, durationInFrames: 150, durationLocked: false, background: { kind: 'solid' as const, color: '$bg' }, ambient: [], elements: [] }));
  return d;
}
const run = (fn: (d: ProjectDocumentData) => unknown) => produce(doc(), (d) => void fn(d));

describe('trim', () => {
  it('batas dan langkah mengikuti fps', () => {
    expect(minSceneFrames(30)).toBe(15);
    expect(minSceneFrames(24)).toBe(12);
    expect(clampDuration(1, 30)).toBe(15);
    expect(clampDuration(10 ** 9, 30)).toBe(SCENE_DURATION_MAX);
    expect(trimStepFrames(30, false)).toBe(30);
    expect(trimStepFrames(30, true)).toBe(3);
    expect(trimStepFrames(24, true)).toBe(2);
  });

  it('AC: mengubah durationInFrames dan MENGUNCI durasi', () => {
    const next = run((d) => trimScene(d, 'a2', 180));
    expect(next.scenes[1]).toMatchObject({ durationInFrames: 180, durationLocked: true });
    expect(next.scenes[0]).toMatchObject({ durationInFrames: 150, durationLocked: false });
  });

  it('dijepit ke minimum; adegan tak dikenal / tanpa perubahan → false', () => {
    const next = run((d) => trimScene(d, 'a1', 2));
    expect(next.scenes[0]!.durationInFrames).toBe(15);
    const d = doc();
    expect(trimScene(d, 'tidak-ada', 100)).toBe(false);
    d.scenes[0]!.durationLocked = true;
    expect(trimScene(d, 'a1', 150)).toBe(false);
  });

  it('adegan yang belum terkunci tetap dikunci walau panjangnya sama (pengguna memilih panjang itu)', () => {
    const d = doc();
    expect(trimScene(d, 'a1', 150)).toBe(true);
    expect(d.scenes[0]!.durationLocked).toBe(true);
  });
});

describe('moveScene', () => {
  it('menggeser satu posisi dan berhenti di ujung', () => {
    expect(run((d) => moveScene(d, 'a2', -1)).scenes.map((s) => s.id)).toEqual(['a2', 'a1', 'a3']);
    expect(run((d) => moveScene(d, 'a2', 1)).scenes.map((s) => s.id)).toEqual(['a1', 'a3', 'a2']);
    const d = doc();
    expect(moveScene(d, 'a1', -1)).toBe(false);
    expect(moveScene(d, 'a3', 1)).toBe(false);
    expect(moveScene(d, 'x', 1)).toBe(false);
  });
});

describe('removeScene', () => {
  it('menghapus adegan dan mengembalikan kartu storyboard ke draft', () => {
    const next = run((d) => removeScene(d, 'a2'));
    expect(next.scenes.map((s) => s.id)).toEqual(['a1', 'a3']);
    expect(next.storyboard.find((c) => c.id === 'sb2')!.status).toBe('draft');
    expect(next.storyboard.find((c) => c.id === 'sb1')!.status).toBe('ready');
  });
  it('adegan tak dikenal → false', () => {
    expect(removeScene(doc(), 'x')).toBe(false);
  });
});
