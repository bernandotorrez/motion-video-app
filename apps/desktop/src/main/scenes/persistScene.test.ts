import { describe, expect, it } from 'vitest';
import { createEmptyProject, type AssetRefData, type ProjectDocumentData, type SceneData, type StoryboardSceneData } from '@gerak/scene-spec';
import { applySceneToProject, upsertScene } from './persistScene';

const sb = (id: string, order: number): StoryboardSceneData => ({ id, order, title: id, narration: '', visualIntent: 'x', targetDurationSec: 3, status: 'draft' }) as StoryboardSceneData;
const scene = (id: string, storyboardId: string, extra: Record<string, unknown> = {}): SceneData =>
  ({ id, storyboardId, name: id, recipe: 'object-spotlight', durationInFrames: 90, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [], elements: [], ...extra }) as SceneData;
const asset = (id: string): AssetRefData => ({ id, kind: 'svg', path: `assets/${id}.svg`, sha256: 'a'.repeat(64), bytes: 10, name: `${id}.svg` }) as AssetRefData;

function doc(withScenes: [string, string][] = [['sa', 'a'], ['sb', 'b']]): ProjectDocumentData {
  const d = createEmptyProject({ title: 't', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.storyboard = withScenes.map(([, storyboardId], i) => sb(storyboardId, i));
  d.scenes = withScenes.map(([id, storyboardId]) => scene(id, storyboardId));
  return d;
}
const ids = (d: ProjectDocumentData) => d.scenes.map((s) => s.id);
const orders = (d: ProjectDocumentData) => Object.fromEntries(d.storyboard.map((s) => [s.id, s.order]));

describe('applySceneToProject', () => {
  it('adegan baru tanpa position masuk menurut order storyboard', () => {
    const d = doc();
    applySceneToProject(d, scene('sc', 'c'), { assets: [], status: 'ready', storyboard: sb('c', 2) });
    expect(ids(d)).toEqual(['sa', 'sb', 'sc']);
    const mid = doc();
    applySceneToProject(mid, scene('sx', 'x'), { assets: [], status: 'ready', storyboard: sb('x', 0.5) });
    expect(ids(mid)).toEqual(['sa', 'sx', 'sb']);
  });

  it('position: 0 menyisipkan di depan dan order storyboard dinomori ulang sesuai urutan adegan', () => {
    const d = doc();
    applySceneToProject(d, scene('sc', 'c'), { assets: [], status: 'ready', storyboard: sb('c', 99), position: 0 });
    expect(ids(d)).toEqual(['sc', 'sa', 'sb']);
    expect(orders(d)).toEqual({ c: 0, a: 1, b: 2 });
  });

  it('position di luar rentang dijepit', () => {
    const d = doc();
    applySceneToProject(d, scene('sc', 'c'), { assets: [], status: 'ready', storyboard: sb('c', 5), position: 99 });
    expect(ids(d)).toEqual(['sa', 'sb', 'sc']);
    const d2 = doc();
    applySceneToProject(d2, scene('sd', 'd'), { assets: [], status: 'ready', storyboard: sb('d', 5), position: -3 });
    expect(ids(d2)).toEqual(['sd', 'sa', 'sb']);
  });

  it('mengganti adegan berstoryboard sama mempertahankan indeksnya (position diabaikan) dan memperbarui kolom storyboard tanpa mengubah order', () => {
    const d = doc();
    applySceneToProject(d, scene('sa2', 'a', { name: 'baru' }), { assets: [], status: 'ready', position: 5, storyboard: { ...sb('a', 42), title: 'Judul baru' } });
    expect(ids(d)).toEqual(['sa2', 'sb']);
    expect(d.storyboard.find((s) => s.id === 'a')).toMatchObject({ title: 'Judul baru', order: 0 });
  });

  it('voiceover.sceneId yang berisi storyboardId diganti id adegan', () => {
    const d = doc();
    d.audio.voiceover = [{ sceneId: 'c', url: 'audio/vo/x.mp3', durationInFrames: 30 } as never, { sceneId: 'sa', url: 'audio/vo/y.mp3', durationInFrames: 30 } as never];
    applySceneToProject(d, scene('sc', 'c'), { assets: [], status: 'ready', storyboard: sb('c', 2) });
    expect(d.audio.voiceover.map((v) => v.sceneId)).toEqual(['sc', 'sa']);
  });

  it('aset digabung tanpa duplikat id; status storyboard terisi', () => {
    const d = doc();
    d.assets = [asset('a1')];
    applySceneToProject(d, scene('sc', 'c'), { assets: [asset('a1'), asset('a2')], status: 'error', storyboard: sb('c', 2) });
    expect(d.assets.map((a) => a.id)).toEqual(['a1', 'a2']);
    expect(d.storyboard.find((s) => s.id === 'c')!.status).toBe('error');
  });
});

describe('upsertScene (dipindah apa adanya)', () => {
  it('mengganti yang ada dan menyisipkan menurut order', () => {
    const d = doc();
    upsertScene(d, scene('sa2', 'a'));
    expect(ids(d)).toEqual(['sa2', 'sb']);
  });
});
