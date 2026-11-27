import { assembleScene, autoFixDocument, iconKeySet, resolveUserLibraryRefs } from '@gerak/ai';
import { formatIssuesForLLM, issuesFromZod, LLMScene, secToFrames, type AssetRefData, type SceneData, type SceneElementData, type StoryboardSceneData } from '@gerak/scene-spec';
import { z } from 'zod';
import { buildSceneContext } from '../../scenes/sceneContext';
import { applySceneToProject } from '../../scenes/persistScene';
import { ensureSessionSnapshot } from '../sessionSnapshot';
import type { McpTool } from '../types';
import { fail, isFailure, okJson, openProjectOrFail } from './common';
import { codeSmokeFailure } from './codeSmoke';
import { allowCodeFor } from './guide';
import { findElements, illustrationRequestProblem } from './sceneRules';

export const MAX_SCENE_JSON_CHARS = 200_000;

const input = z.object({
  projectId: z.string().min(1).describe('Project id.'),
  sceneId: z.string().min(1).optional().describe('Replace this existing scene (id and position are kept). Omit to ADD a new scene — retrying without sceneId adds a duplicate.'),
  position: z.number().int().min(0).optional().describe('Insert index for a NEW scene (default: at the end).'),
  storyboard: z
    .object({
      title: z.string().min(1).max(80),
      narration: z.string().max(3000).describe('What would be said (shown as text only in this channel).'),
      onScreenText: z.string().max(300).optional(),
      visualIntent: z.string().min(1).max(1000).describe('Plain-language description of what the scene shows.'),
      durationSec: z.number().min(1).max(120).describe('Scene length in seconds; this sets the length, not the scene JSON.'),
    })
    .describe('The scene\'s storyboard entry.'),
  scene: z.record(z.string(), z.unknown()).describe('The scene object exactly as described in gerak_guide (no id/storyboardId/generatedBy/validation).'),
});

const encode = (s: string) => new TextEncoder().encode(s);

export const writeSceneTool: McpTool<typeof input> = {
  name: 'gerak_write_scene',
  description:
    'Create or replace ONE scene. The scene goes through the same validation, repair and choreography as scenes made inside Gerak Studio. On success it is saved and you get {sceneId, durationInFrames, warnings, fixes}. On failure NOTHING is saved and the error lists exactly what to fix. Afterwards call gerak_preview_frames and look at the result.',
  input,
  async run({ projectId, sceneId, position, storyboard, scene }, { services }) {
    const json = JSON.stringify(scene);
    if (json.length > MAX_SCENE_JSON_CHARS) return fail(`The scene JSON is ${Math.round(json.length / 1000)} KB; the limit is 200 KB. Simplify it or split the content over more scenes.`);
    const project = await openProjectOrFail(services, projectId);
    if (isFailure(project)) return project;

    const existing = sceneId !== undefined ? project.scenes.find((s) => s.id === sceneId) : undefined;
    if (sceneId !== undefined && !existing) {
      return fail(`Scene "${sceneId}" was not found in project "${projectId}". Scene ids: ${project.scenes.map((s) => s.id).join(', ') || '(none yet; omit sceneId to add one)'}.`);
    }

    const parsed = LLMScene.safeParse(scene);
    if (!parsed.success) return fail(`The scene object is not valid (nothing was saved):\n${formatIssuesForLLM(issuesFromZod(parsed.error, scene))}`);
    const elements = parsed.data.elements as SceneElementData[];

    const requestProblem = illustrationRequestProblem(elements);
    if (requestProblem) return fail(requestProblem);
    if (findElements(elements, (e) => e.type === 'code').length > 0 && !allowCodeFor(services)) {
      return fail('Code elements are a Pro feature (or they are turned off in Gerak Studio Settings → Claude Code/AI). Build this visual with built-in elements, an SVG from gerak_import_svg, keyframes or partMotion instead. Nothing was saved.');
    }

    const storyboardId = existing?.storyboardId ?? services.newId();
    const fps = project.settings.fps;
    const entry: StoryboardSceneData = {
      id: storyboardId,
      order: project.storyboard.find((s) => s.id === storyboardId)?.order ?? project.storyboard.length,
      title: storyboard.title,
      narration: storyboard.narration,
      ...(storyboard.onScreenText !== undefined ? { onScreenText: storyboard.onScreenText } : {}),
      visualIntent: storyboard.visualIntent,
      targetDurationSec: storyboard.durationSec,
      status: 'ready',
    };
    const { validation } = buildSceneContext(project, await services.userLibrary.items(), await iconKeySet());
    const assembled = assembleScene({
      data: scene, rawText: json, stopReason: 'end_turn', usage: { input: 0, output: 0 }, model: 'mcp', provider: 'claude-code',
      project, storyboard: entry, frames: secToFrames(storyboard.durationSec, fps), validation, sceneId: existing?.id ?? services.newId(), now: services.now(), allowCode: true,
    });
    if (assembled.status === 'invalid') return fail(`The scene did not pass validation. Fix these and call gerak_write_scene again (nothing was saved):\n${formatIssuesForLLM(assembled.issues)}`);

    const assets: AssetRefData[] = [];
    const refs = await resolveUserLibraryRefs(assembled.scene, {
      svgOf: (id) => services.userLibrary.svgOf(id),
      register: async (name, svg) => {
        const out = await services.assets.importBytes(projectId, name, encode(svg));
        if (!out.ok) return undefined;
        assets.push(out.ref);
        return { assetId: out.ref.id };
      },
    });
    let final: SceneData = refs.warnings.length > 0 ? { ...refs.scene, validation: { warnings: [...(refs.scene.validation?.warnings ?? []), ...refs.warnings].map((w) => w.slice(0, 300)).slice(0, 50) } } : refs.scene;
    const fixed = autoFixDocument({ ...project, assets: [...project.assets, ...assets], storyboard: [entry], scenes: [final] }, validation);
    final = fixed.doc.scenes[0] ?? final;

    const smokeFailure = await codeSmokeFailure(services, project, final);
    if (smokeFailure) return fail(smokeFailure);

    await ensureSessionSnapshot(services, projectId);
    const fresh = await services.projects.open(projectId);
    applySceneToProject(fresh, final, { assets, status: 'ready', storyboard: entry, ...(existing === undefined && position !== undefined ? { position } : {}) });
    await services.projects.save(projectId, fresh);
    return okJson({
      sceneId: final.id,
      durationInFrames: final.durationInFrames,
      warnings: assembled.warnings.slice(0, 20).map((w) => `${w.idPath || w.path}: ${w.message}`),
      fixes: fixed.fixes.length,
    });
  },
};
