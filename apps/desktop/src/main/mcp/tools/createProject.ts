import { ASPECTS } from '@gerak/scene-spec';
import { listThemes } from '@gerak/themes';
import { z } from 'zod';
import type { McpTool } from '../types';
import { fail, okJson } from './common';

const input = z.object({
  title: z.string().trim().min(1).max(120).describe('Video title.'),
  aspect: z.enum(ASPECTS).describe('9:16 for Reels/TikTok/Shorts, 16:9 for YouTube, 1:1 or 4:5 for feeds.'),
  themeId: z.string().min(1).max(60).describe('Theme id from gerak_guide.'),
  brief: z.string().max(4000).optional().describe('What the video is about (kept with the project).'),
  language: z.string().min(2).max(10).optional().describe('Language code of the narration/on-screen text, default "id".'),
});

export const createProjectTool: McpTool<typeof input> = {
  name: 'gerak_create_project',
  description: 'Create an empty Gerak project (one per video). Returns projectId, the folder on disk, and the canvas settings. Then add scenes with gerak_write_scene.',
  input,
  async run({ title, aspect, themeId, brief, language }, { services }) {
    const themes = listThemes();
    if (!themes.some((t) => t.id === themeId)) return fail(`Unknown themeId "${themeId}". Valid theme ids: ${themes.map((t) => t.id).join(', ')}.`);
    const doc = await services.projects.create({ title, aspect, themeId, ...(brief !== undefined ? { brief } : {}), ...(language !== undefined ? { language } : {}) });
    const { width, height, fps } = doc.settings;
    return okJson({ projectId: doc.id, folder: await services.projects.folderOf(doc.id), settings: { aspect, themeId, width, height, fps } });
  },
};
