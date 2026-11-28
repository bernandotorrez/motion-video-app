import { createEmptyProject } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import { ctxFor, fakeServices, textOf } from '../testing/fakeServices';
import { applyRecipeTool } from './applyRecipe';

describe('gerak_apply_recipe', () => {
  it('membangun adegan valid dari recipe bawaan + sceneKit + lighting dan mengembalikan elementIds', async () => {
    const doc = createEmptyProject({ title: 'Demo', aspect: '9:16', themeId: 'cinematic-story', id: 'p1', seed: 7 });
    const { services, store } = fakeServices({ docs: [doc] });

    const res = await applyRecipeTool.run(
      applyRecipeTool.input.parse({
        projectId: 'p1',
        recipe: 'hero-landscape-title',
        slots: {
          title: 'Kerajaan yang ==HILANG==',
          subtitle: 'Kisah Nusantara',
          hero: { libraryId: 'cine/jong-ship' },
        },
        storyboard: {
          title: 'Pembuka',
          narration: 'Dahulu kala berdirilah kerajaan maritim megah.',
          visualIntent: 'Kapal jong di laut malam',
          durationSec: 5,
        },
        sceneKit: { kitId: 'sea-night', variant: 'night-moon' },
        lighting: { preset: 'night-moon', direction: 300 },
        atmosphere: { color: '$bg2', strength: 0.25, fog: true },
      }),
      ctxFor(services),
    );

    expect(res.isError).toBeUndefined();
    const out = JSON.parse(textOf(res)) as { sceneId: string; recipe: string; durationInFrames: number; elementIds: string[] };
    expect(out.recipe).toBe('hero-landscape-title');
    expect(out.durationInFrames).toBe(150);
    expect(out.elementIds).toContain('hero');
    expect(out.elementIds).toContain('judul');
    const saved = store.docs.get('p1')!;
    expect(saved.scenes).toHaveLength(1);
    expect(saved.scenes[0]!.sceneKit?.kitId).toBe('sea-night');
    expect(saved.scenes[0]!.lighting?.preset).toBe('night-moon');
  });

  it('mendukung { assetId } dari gerak_import_svg pada slot prop dan menolak assetId tak dikenal', async () => {
    const doc = createEmptyProject({ title: 'Demo', aspect: '9:16', themeId: 'kawaii-explainer', id: 'p2', seed: 1 });
    doc.assets.push({ id: 'svg-car', kind: 'svg', path: 'assets/svg-car.svg', sha256: '0'.repeat(64), bytes: 120, name: 'car.svg' });
    const { services, store } = fakeServices({ docs: [doc] });

    const okRes = await applyRecipeTool.run(
      applyRecipeTool.input.parse({
        projectId: 'p2',
        recipe: 'object-spotlight',
        slots: { title: 'Mobil ==Merah== Melaju', hero: { assetId: 'svg-car' }, callouts: ['Cepat', 'Rapi'] },
        storyboard: { title: 'Mobil', narration: 'Mobil melaju di malam hari.', visualIntent: 'Mobil merah', durationSec: 4 },
      }),
      ctxFor(services),
    );
    expect(okRes.isError).toBeUndefined();
    const hero = store.docs.get('p2')!.scenes[0]!.elements.find((e) => e.id === 'hero');
    expect(hero?.type).toBe('illustration');
    if (hero?.type === 'illustration') expect(hero.source).toEqual({ assetId: 'svg-car' });

    const badRes = await applyRecipeTool.run(
      applyRecipeTool.input.parse({
        projectId: 'p2',
        recipe: 'object-spotlight',
        slots: { title: 'Hilang', hero: { assetId: 'tidak-ada' } },
        storyboard: { title: 'X', narration: '', visualIntent: 'X', durationSec: 3 },
      }),
      ctxFor(services),
    );
    expect(badRes.isError).toBe(true);
    expect(textOf(badRes)).toContain('tidak-ada');
  });
});
