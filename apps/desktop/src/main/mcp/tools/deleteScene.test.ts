import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createEmptyProject, validateDocument, type ProjectDocumentData, type SceneData } from '@gerak/scene-spec';
import { ctxFor, fakeServices, textOf } from '../testing/fakeServices';
import { deleteSceneTool } from './deleteScene';

const cinematic = JSON.parse(readFileSync(new URL('../../../../../../tests/fixtures/spec-v3-cinematic.json', import.meta.url), 'utf8')) as { scenes: SceneData[] };
const project = (n = 3): ProjectDocumentData => {
  const d = createEmptyProject({ title: 'Uji', aspect: '9:16', themeId: 'cinematic-story', id: 'p1', seed: 1 });
  for (let i = 0; i < n; i += 1) {
    d.storyboard.push({ id: `sb${i}`, order: i, title: `Adegan ${i}`, narration: '', visualIntent: 'x', targetDurationSec: 6, status: 'ready' } as never);
    d.scenes.push({ ...structuredClone(cinematic.scenes[0]!), id: `s${i}`, storyboardId: `sb${i}` });
  }
  return d;
};
const run = (t: ReturnType<typeof fakeServices>, input: Record<string, unknown>) => deleteSceneTool.run(deleteSceneTool.input.parse({ projectId: 'p1', ...input }), ctxFor(t.services));
const saved = (t: ReturnType<typeof fakeServices>) => t.store.docs.get('p1')!;

describe('gerak_delete_scene', () => {
  it('adegan dan entri storyboard-nya hilang; remaining benar; order dinomori ulang; snapshot dibuat', async () => {
    const t = fakeServices({ docs: [project()] });
    const r = await run(t, { sceneId: 's1' });
    expect(JSON.parse(textOf(r))).toEqual({ removed: 's1', remaining: 2 });
    const doc = saved(t);
    expect(doc.scenes.map((s) => s.id)).toEqual(['s0', 's2']);
    expect(doc.storyboard.map((s) => [s.id, s.order])).toEqual([['sb0', 0], ['sb2', 1]]);
    expect(t.store.snapshots).toEqual(['p1']);
    expect(validateDocument(doc).ok).toBe(true);
  });

  it('voiceover milik adegan yang dihapus ikut dilepas sehingga dokumen tetap valid', async () => {
    const d = project();
    d.audio.voiceover.push({ id: 'v1', sceneId: 's1', path: 'audio/v1.mp3', durationMs: 1000 } as never);
    const t = fakeServices({ docs: [d] });
    const r = await run(t, { sceneId: 's1' });
    expect(r.isError).toBeFalsy();
    expect(saved(t).audio.voiceover).toEqual([]);
  });

  it('sceneId tak dikenal → isError dengan id yang sah; tidak ada yang tersimpan', async () => {
    const t = fakeServices({ docs: [project()] });
    const r = await run(t, { sceneId: 'hantu' });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('s0');
    expect(t.store.saves).toBe(0);
    expect(t.store.snapshots).toEqual([]);
  });

  it('menghapus adegan terakhir diizinkan (proyek kosong yang sah)', async () => {
    const t = fakeServices({ docs: [project(1)] });
    const r = await run(t, { sceneId: 's0' });
    expect(JSON.parse(textOf(r))).toEqual({ removed: 's0', remaining: 0 });
    expect(saved(t).scenes).toEqual([]);
  });

  it('projectId tak dikenal → isError', async () => {
    const t = fakeServices({ docs: [project()] });
    const r = await deleteSceneTool.run(deleteSceneTool.input.parse({ projectId: 'nope', sceneId: 's0' }), ctxFor(t.services));
    expect(r.isError).toBe(true);
  });
});
