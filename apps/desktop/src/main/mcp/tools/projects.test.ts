import { describe, expect, it } from 'vitest';
import { createEmptyProject, type ProjectDocumentData, type SceneData } from '@gerak/scene-spec';
import { ctxFor, fakeServices, textOf } from '../testing/fakeServices';
import { getProjectTool, listProjectsTool } from './projects';

function projectWithScenes(): ProjectDocumentData {
  const d = createEmptyProject({ title: 'Langit', aspect: '9:16', themeId: 'kids-cartoon', id: 'p1', seed: 1 });
  d.storyboard = [{ id: 'sb1', order: 0, title: 'Pembuka', narration: 'n', visualIntent: 'v', targetDurationSec: 3, status: 'ready' } as never];
  d.scenes = [{ id: 's1', storyboardId: 'sb1', name: 'Pembuka', recipe: 'object-spotlight', durationInFrames: 90, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [], elements: [{ id: 'judul', name: 'Judul', type: 'text', from: 0, text: 'Halo', transform: { x: 0, y: 0 }, style: { font: '$display', size: 80, weight: 800, color: '$ink', align: 'center' } }] } as unknown as SceneData];
  return d;
}
const setup = () => fakeServices({ docs: [projectWithScenes()] }).services;

describe('gerak_list_projects', () => {
  it('mengembalikan id, judul, rasio, tema, dan durasi', async () => {
    const r = await listProjectsTool.run(listProjectsTool.input.parse({}), ctxFor(setup()));
    const list = JSON.parse(textOf(r)) as { id: string; title: string; aspect: string; themeId: string; durationSec: number }[];
    expect(list).toEqual([{ id: 'p1', title: 'Langit', aspect: '9:16', themeId: 'kids-cartoon', durationSec: 3, updatedAt: expect.any(String) }]);
  });
});

describe('gerak_get_project', () => {
  it('tanpa sceneId: ringkasan; dengan sceneId: adegan lengkap', async () => {
    const services = setup();
    const outline = JSON.parse(textOf(await getProjectTool.run(getProjectTool.input.parse({ projectId: 'p1' }), ctxFor(services)))) as { title: string; scenes: { id: string }[] };
    expect(outline.title).toBe('Langit');
    expect(outline.scenes.map((s) => s.id)).toEqual(['s1']);
    const scene = JSON.parse(textOf(await getProjectTool.run(getProjectTool.input.parse({ projectId: 'p1', sceneId: 's1' }), ctxFor(services)))) as SceneData;
    expect(scene.elements[0]).toMatchObject({ id: 'judul', type: 'text' });
  });

  it('projectId tak dikenal → isError yang menyebut id itu dan daftar id sah; server tidak melempar', async () => {
    const r = await getProjectTool.run(getProjectTool.input.parse({ projectId: 'hantu' }), ctxFor(setup()));
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('hantu');
    expect(textOf(r)).toContain('p1');
    expect(textOf(r)).toContain('gerak_list_projects');
  });

  it('sceneId tak dikenal → isError yang menyebut id adegan yang sah', async () => {
    const r = await getProjectTool.run(getProjectTool.input.parse({ projectId: 'p1', sceneId: 'xx' }), ctxFor(setup()));
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('xx');
    expect(textOf(r)).toContain('s1');
  });
});
