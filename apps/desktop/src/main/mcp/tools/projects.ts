import { projectOutline } from '@gerak/ai';
import { z } from 'zod';
import type { McpTool } from '../types';
import { fail, isFailure, ok, okJson, openProjectOrFail } from './common';

const none = z.object({});

export const listProjectsTool: McpTool<typeof none> = {
  name: 'gerak_list_projects',
  description: 'List existing Gerak projects (id, title, aspect, theme, duration, last update).',
  input: none,
  async run(_input, { services }) {
    const list = await services.projects.list();
    return okJson(list.map((p) => ({ id: p.id, title: p.title, aspect: p.aspect, themeId: p.themeId, durationSec: Math.round(p.durationSec * 10) / 10, updatedAt: p.updatedAt })));
  },
};

const getInput = z.object({
  projectId: z.string().min(1).describe('Project id from gerak_list_projects or gerak_create_project.'),
  sceneId: z.string().min(1).optional().describe('Return this one scene in full instead of the project outline.'),
});

export const getProjectTool: McpTool<typeof getInput> = {
  name: 'gerak_get_project',
  description: 'Read a project. Without sceneId: an outline (title, canvas, scenes with their elements). With sceneId: that scene as full JSON (use it before gerak_edit_scene).',
  input: getInput,
  async run({ projectId, sceneId }, { services }) {
    const project = await openProjectOrFail(services, projectId);
    if (isFailure(project)) return project;
    if (sceneId === undefined) return ok(projectOutline(project));
    const scene = project.scenes.find((s) => s.id === sceneId);
    if (!scene) return fail(`Scene "${sceneId}" was not found in project "${projectId}". Scene ids: ${project.scenes.map((s) => s.id).join(', ') || '(none yet)'}.`);
    return okJson(scene);
  },
};
