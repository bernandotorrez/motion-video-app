import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createEmptyProject, type ProjectDocumentData, type SceneData } from '@gerak/scene-spec';
import { ctxFor, fakeServices, textOf } from '../testing/fakeServices';
import { reorderScenesTool } from './reorderScenes';

const cinematic = JSON.parse(readFileSync(new URL('../../../../../../tests/fixtures/spec-v3-cinematic.json', import.meta.url), 'utf8')) as { scenes: SceneData[] };
const project = (): ProjectDocumentData => {
  const d = createEmptyProject({ title: 'Uji', aspect: '9:16', themeId: 'cinematic-story', id: 'p1', seed: 1 });
  for (let i = 0; i < 3; i += 1) {
    d.storyboard.push({ id: `sb${i}`, order: i, title: `Adegan ${i}`, narration: '', visualIntent: 'x', targetDurationSec: 6, status: 'ready' } as never);
    d.scenes.push({ ...structuredClone(cinematic.scenes[0]!), id: `s${i}`, storyboardId: `sb${i}` });
  }
  return d;
};
const run = (t: ReturnType<typeof fakeServices>, order: string[]) => reorderScenesTool.run(reorderScenesTool.input.parse({ projectId: 'p1', order }), ctxFor(t.services));
const saved = (t: ReturnType<typeof fakeServices>) => t.store.docs.get('p1')!;

describe('gerak_reorder_scenes', () => {
  it('himpunan id persis sama → urutan berubah dan order storyboard dinomori ulang', async () => {
    const t = fakeServices({ docs: [project()] });
    const r = await run(t, ['s2', 's0', 's1']);
    expect(r.isError).toBeFalsy();
    const doc = saved(t);
    expect(doc.scenes.map((s) => s.id)).toEqual(['s2', 's0', 's1']);
    expect(doc.storyboard.map((s) => [s.id, s.order]).sort()).toEqual([['sb0', 1], ['sb1', 2], ['sb2', 0]]);
    expect(t.store.snapshots).toEqual(['p1']);
  });

  it('id kurang, lebih, ganda atau asing → ditolak tanpa perubahan dan pesan menyebut masalahnya', async () => {
    const cases: [string[], RegExp][] = [
      [['s0', 's1'], /s2/],
      [['s0', 's1', 's2', 's3'], /s3/],
      [['s0', 's0', 's1'], /s0/],
      [['s0', 's1', 'hantu'], /hantu/],
    ];
    for (const [order, expected] of cases) {
      const t = fakeServices({ docs: [project()] });
      const r = await run(t, order);
      expect(r.isError, order.join()).toBe(true);
      expect(textOf(r)).toMatch(expected);
      expect(t.store.saves).toBe(0);
    }
  });

  it('urutan yang sama tidak menulis apa pun', async () => {
    const t = fakeServices({ docs: [project()] });
    const r = await run(t, ['s0', 's1', 's2']);
    expect(r.isError).toBeFalsy();
    expect(t.store.saves).toBe(0);
  });

  it('projectId tak dikenal → isError', async () => {
    const t = fakeServices({ docs: [project()] });
    const r = await reorderScenesTool.run(reorderScenesTool.input.parse({ projectId: 'nope', order: ['s0'] }), ctxFor(t.services));
    expect(r.isError).toBe(true);
  });
});
