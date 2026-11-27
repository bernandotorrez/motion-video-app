import { autoFixDocument, EditPatchOp, decodePatch, formatPatchError, iconKeySet } from '@gerak/ai';
import { applyIdPatch, formatIssuesForLLM } from '@gerak/scene-spec';
import { z } from 'zod';
import { codeSignature } from '../../scenes/codeSignature';
import { buildSceneContext } from '../../scenes/sceneContext';
import { ensureSessionSnapshot } from '../sessionSnapshot';
import type { McpTool } from '../types';
import { codeSmokeFailure } from './codeSmoke';
import { fail, isFailure, okJson, openProjectOrFail } from './common';
import { allowCodeFor } from './guide';
import { illustrationRequestProblem } from './sceneRules';

const input = z.object({
  projectId: z.string().min(1).describe('Project id.'),
  sceneId: z.string().min(1).describe('The scene to change.'),
  patch: z
    .array(EditPatchOp)
    .min(1)
    .max(200)
    .describe(
      'JSON Patch operations (RFC 6902) with ID-based paths, all inside this scene: "/scenes/@<sceneId>/elements/@<elementId>/style/size". Each value goes in "valueJson" as JSON text (a string needs inner quotes: "\\"#FF9A52\\"").',
    ),
});

export const editSceneTool: McpTool<typeof input> = {
  name: 'gerak_edit_scene',
  description:
    'Make a small, precise change to ONE existing scene (colors, sizes, text, timing, adding/removing an element) without rewriting it. Read the scene first with gerak_get_project. Paths must start with "/scenes/@<sceneId>/"; the scene id and storyboard link cannot change. Validated on a copy: on failure nothing is saved and the error says what to fix. For bigger changes use gerak_write_scene with sceneId.',
  input,
  async run({ projectId, sceneId, patch }, { services }) {
    const project = await openProjectOrFail(services, projectId);
    if (isFailure(project)) return project;
    const scene = project.scenes.find((s) => s.id === sceneId);
    if (!scene) return fail(`Scene "${sceneId}" was not found in project "${projectId}". Scene ids: ${project.scenes.map((s) => s.id).join(', ') || '(none)'}.`);

    const prefix = `/scenes/@${sceneId}/`;
    const frozen = new Set([`${prefix}id`, `${prefix}storyboardId`]);
    const stray = patch.flatMap((o) => [o.path, ...(o.from !== undefined ? [o.from] : [])]).filter((p) => !p.startsWith(prefix) || frozen.has(p) || [...frozen].some((f) => p.startsWith(`${f}/`)));
    if (stray.length > 0) {
      return fail(`Every path (and "from") must start with "${prefix}" and must not change the scene's id or storyboardId. Offending: ${stray.slice(0, 5).join(', ')}. To change other scenes, call this tool per scene; to change the storyboard use gerak_write_scene. Nothing was saved.`);
    }
    const decoded = decodePatch(patch);
    if (!decoded.ok) return fail(`${decoded.message} Nothing was saved.`);

    const { validation } = buildSceneContext(project, await services.userLibrary.items(), await iconKeySet());
    const applied = applyIdPatch(project, decoded.ops, { ctx: validation });
    if (!applied.ok) {
      const issues = applied.error.issues ? `\n${formatIssuesForLLM(applied.error.issues)}` : '';
      return fail(`The patch could not be applied: ${formatPatchError(applied.error)}${issues}\nNothing was saved.`);
    }
    const allowCode = allowCodeFor(services);
    const codeChanged = codeSignature(applied.doc) !== codeSignature(project);
    if (codeChanged && !allowCode) {
      return fail('Changing code elements is a Pro feature (or it is turned off in Gerak Studio Settings). Edit other properties, or use built-in elements instead. Nothing was saved.');
    }
    const fixed = autoFixDocument(applied.doc, validation);
    const patched = fixed.doc.scenes.find((s) => s.id === sceneId) ?? applied.doc.scenes.find((s) => s.id === sceneId)!;
    const requestProblem = illustrationRequestProblem(patched.elements);
    if (requestProblem) return fail(requestProblem);
    if (codeChanged) {
      const smokeFailure = await codeSmokeFailure(services, project, patched);
      if (smokeFailure) return fail(smokeFailure);
    }

    await ensureSessionSnapshot(services, projectId);
    const fresh = await services.projects.open(projectId);
    const at = fresh.scenes.findIndex((s) => s.id === sceneId);
    if (at < 0 || JSON.stringify(fresh.scenes[at]) !== JSON.stringify(scene)) {
      return fail(`Scene "${sceneId}" changed (probably in Gerak Studio) while this edit was prepared. Nothing was saved; read it again with gerak_get_project and retry.`);
    }
    fresh.scenes[at] = patched;
    await services.projects.save(projectId, fresh);
    return okJson({
      sceneId,
      durationInFrames: patched.durationInFrames,
      applied: decoded.ops.length,
      warnings: applied.warnings.slice(0, 20).map((w) => `${w.idPath || w.path}: ${w.message}`),
      fixes: fixed.fixes.length,
    });
  },
};
