import { describe, expect, it } from 'vitest';
import { ctxFor, fakeServices, textOf } from '../testing/fakeServices';
import { createProjectTool } from './createProject';

const run = (input: unknown) => {
  const t = fakeServices();
  return createProjectTool.run(createProjectTool.input.parse(input), ctxFor(t.services)).then((r) => ({ r, store: t.store }));
};

describe('gerak_create_project', () => {
  it('membuat proyek dan mengembalikan projectId, folder, dan pengaturan kanvas', async () => {
    const { r, store } = await run({ title: 'Kenapa langit biru', aspect: '9:16', themeId: 'cinematic-story', brief: 'Sains untuk anak' });
    const out = JSON.parse(textOf(r)) as { projectId: string; folder: string; settings: { aspect: string; themeId: string; width: number; height: number; fps: number } };
    expect(store.docs.has(out.projectId)).toBe(true);
    expect(out.folder).toContain(out.projectId);
    expect(out.settings).toMatchObject({ aspect: '9:16', themeId: 'cinematic-story', width: 1080, height: 1920, fps: 30 });
    expect(store.docs.get(out.projectId)!.meta.brief).toBe('Sains untuk anak');
  });

  it('judul kosong atau rasio tak sah ditolak skema', () => {
    expect(createProjectTool.input.safeParse({ title: '   ', aspect: '9:16', themeId: 'kids-cartoon' }).success).toBe(false);
    expect(createProjectTool.input.safeParse({ title: 'x', aspect: '3:2', themeId: 'kids-cartoon' }).success).toBe(false);
  });

  it('themeId tak dikenal → isError dengan daftar id sah', async () => {
    const { r } = await run({ title: 'x', aspect: '9:16', themeId: 'tidak-ada' });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('kids-cartoon');
  });
});
