import { describe, expect, it } from 'vitest';
import { lintSceneQuality, validateDocument } from '@gerak/scene-spec';
import { createLibraryIndex } from '../library/search';
import { planInputFor, promptThemeOf, resolveThemeColor, themeLibraryItemsFor, themeValidationIds } from '../pipeline';
import { AnthropicProvider } from '../providers/anthropic';
import { createAIFetch } from '../replay/replay';
import { FIXTURES_DIR } from '../testing/fixturesDir';
import { plan, toStoryboard } from './plan';
import { generateScenes } from './repair';
import { CINE_BRIEF, CINE_PLAN_RESPONSE, goldenProject, KAWAII_BRIEF, KAWAII_PLAN_RESPONSE } from './__fixtures__/themeCases';

const replayProvider = () =>
  new AnthropicProvider({
    apiKey: 'replay-valid-0000000000',
    fetch: createAIFetch({ mode: 'replay', dir: FIXTURES_DIR }),
    retry: { maxAttempts: 1 },
  });

describe('AC Tema Alpha Replay (T-106 & T-107)', () => {
  it('AC T-106: cinematic-story replay menghasilkan 6 adegan sinematik valid dan lolos lintSceneQuality = 0', async () => {
    const provider = replayProvider();
    const project = goldenProject('cinematic-story', CINE_BRIEF, CINE_PLAN_RESPONSE, 'e2e-cinematic-story');
    const planned = await plan(provider, planInputFor(project, { text: CINE_BRIEF, durationSec: 30, quality: 'balanced' }));
    let n = 0;
    project.storyboard = toStoryboard(planned.output.scenes, () => `sb${++n}`);

    const theme = promptThemeOf(project);
    const res = await generateScenes(provider, {
      project,
      theme,
      library: createLibraryIndex(themeLibraryItemsFor('cinematic-story')),
      validation: {
        resolveColor: (c) => resolveThemeColor(c, 'cinematic-story'),
        libraryIds: themeValidationIds(),
      },
    });
    expect(res.results.every((r) => r.status === 'ready')).toBe(true);
    project.scenes = res.results.filter((r) => r.status === 'ready').map((r) => r.scene);
    expect(validateDocument(project, { resolveColor: (c) => resolveThemeColor(c, 'cinematic-story'), libraryIds: themeValidationIds() }).ok).toBe(true);
    expect(lintSceneQuality(project, { themeHasLook: true })).toEqual([]);
  });

  it('AC T-107: brief "kenapa bulan seperti mengikuti kita" (replay kawaii-explainer) menghasilkan kawaii/moon + face rig berkedip & bicara', async () => {
    const provider = replayProvider();
    const project = goldenProject('kawaii-explainer', KAWAII_BRIEF, KAWAII_PLAN_RESPONSE, 'e2e-kawaii-explainer');
    const planned = await plan(provider, planInputFor(project, { text: KAWAII_BRIEF, durationSec: 30, quality: 'balanced' }));
    let n = 0;
    project.storyboard = toStoryboard(planned.output.scenes, () => `sb${++n}`);

    const res = await generateScenes(provider, {
      project,
      theme: promptThemeOf(project),
      library: createLibraryIndex(themeLibraryItemsFor('kawaii-explainer')),
      validation: {
        resolveColor: (c) => resolveThemeColor(c, 'kawaii-explainer'),
        libraryIds: themeValidationIds(),
      },
    });
    const scenes = res.results.filter((r) => r.status === 'ready').map((r) => r.scene);
    expect(scenes).toHaveLength(6);
    const opening = scenes[0]!;
    const hasMoon = opening.elements.some((e) => e.type === 'illustration' && 'libraryId' in e.source && e.source.libraryId === 'kawaii/moon');
    const hasTalkingFace = opening.elements.some((e) => e.type === 'face' && e.attachTo === 'maskot' && e.talking === true);
    expect(hasMoon).toBe(true);
    expect(hasTalkingFace).toBe(true);
    project.scenes = scenes;
    expect(lintSceneQuality(project, { themeHasLook: true })).toEqual([]);
  });
});
