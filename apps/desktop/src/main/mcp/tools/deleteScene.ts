import { z } from 'zod';
import { renumberStoryboard } from '../../scenes/persistScene';
import { ensureSessionSnapshot } from '../sessionSnapshot';
import type { McpTool } from '../types';
import { fail, isFailure, okJson, openProjectOrFail } from './common';

const input = z.object({
  projectId: z.string().min(1).describe('Project id.'),
  sceneId: z.string().min(1).describe('The scene to remove.'),
});

export const deleteSceneTool: McpTool<typeof input> = {
  name: 'gerak_delete_scene',
  description:
    'Remove one scene together with its storyboard entry and any voice-over attached to it. A project snapshot is taken first (once per session), so the user can restore it in Gerak Studio. Removing the last scene is allowed.',
  input,
  async run({ projectId, sceneId }, { services }) {
    const project = await openProjectOrFail(services, projectId);
    if (isFailure(project)) return project;
    if (!project.scenes.some((s) => s.id === sceneId)) {
      return fail(`Scene "${sceneId}" was not found in project "${projectId}". Scene ids: ${project.scenes.map((s) => s.id).join(', ') || '(none)'}.`);
    }
    await ensureSessionSnapshot(services, projectId);
    const fresh = await services.projects.open(projectId);
    const scene = fresh.scenes.find((s) => s.id === sceneId);
    if (!scene) return fail(`Scene "${sceneId}" is already gone (probably removed in Gerak Studio). Nothing was changed.`);
    fresh.scenes = fresh.scenes.filter((s) => s.id !== sceneId);
    fresh.storyboard = fresh.storyboard.filter((s) => s.id !== scene.storyboardId);
    // Voiceover menunjuk id adegan; tanpa adegan itu dokumen tidak valid (ref-scene). Berkas audionya tetap di folder proyek.
    fresh.audio.voiceover = fresh.audio.voiceover.filter((v) => v.sceneId !== scene.id && v.sceneId !== scene.storyboardId);
    renumberStoryboard(fresh);
    await services.projects.save(projectId, fresh);
    return okJson({ removed: sceneId, remaining: fresh.scenes.length });
  },
};
