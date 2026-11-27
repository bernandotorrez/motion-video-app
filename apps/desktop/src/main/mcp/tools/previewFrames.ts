import { criticFrameNumbers } from '@gerak/ai';
import { z } from 'zod';
import type { McpContent, McpTool } from '../types';
import { fail, isFailure, openProjectOrFail } from './common';

const input = z.object({
  projectId: z.string().min(1).describe('Project id.'),
  sceneId: z.string().min(1).describe('Scene to look at.'),
  frames: z.array(z.number().int()).min(1).max(4).optional().describe('Frame numbers (0-based, at most 4). Default: three frames at 25%, 60% and 95% of the scene.'),
  width: z.number().int().min(16).max(720).optional().describe('Image width in px (default 540).'),
});

export const previewFramesTool: McpTool<typeof input> = {
  name: 'gerak_preview_frames',
  description:
    'Render still frames of ONE scene as PNG images so you can look at your work. Use it after gerak_write_scene / gerak_edit_scene and check composition, text legibility, overlaps and whether the scene reads at a glance. Returns the frame numbers as text followed by one image per frame.',
  input,
  async run({ projectId, sceneId, frames, width }, { services, signal }) {
    const project = await openProjectOrFail(services, projectId);
    if (isFailure(project)) return project;
    if (project.scenes.length === 0) return fail('The project has no scenes yet. Add one with gerak_write_scene first.');
    const scene = project.scenes.find((s) => s.id === sceneId);
    if (!scene) return fail(`Scene "${sceneId}" was not found in project "${projectId}". Scene ids: ${project.scenes.map((s) => s.id).join(', ')}.`);

    const last = scene.durationInFrames - 1;
    const wanted = frames ?? criticFrameNumbers(scene.durationInFrames);
    const outside = wanted.filter((f) => f < 0 || f > last);
    if (outside.length > 0) return fail(`Frame ${outside.join(', ')} is outside this scene. Valid frames are 0..${last} (the scene has ${scene.durationInFrames} frames).`);

    const storyboard = project.storyboard.find((s) => s.id === scene.storyboardId);
    // Dokumen satu-adegan: render lebih cepat; jendela render sudah membungkusnya dengan gerbang elemen code.
    const doc = { ...project, storyboard: storyboard ? [storyboard] : [], scenes: [scene] };
    const images = await services.frames(doc, wanted, width ?? 540, signal);
    const content: McpContent[] = [{ type: 'text', text: `Scene "${scene.name}" (${scene.id}), frames ${wanted.join(', ')} of 0..${last}.` }];
    for (const img of images) content.push({ type: 'image', data: typeof img === 'string' ? img : Buffer.from(img).toString('base64'), mimeType: 'image/png' });
    return { content };
  },
};
