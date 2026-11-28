import { buildSceneSystemBlock, promptThemeOf } from '@gerak/ai';
import { ASPECTS, createEmptyProject, type ProjectDocumentData, type VideoAspect } from '@gerak/scene-spec';
import { listThemes } from '@gerak/themes';
import { z } from 'zod';
import type { McpServices, McpTool } from '../types';
import { fail, ok } from './common';

/** Elemen `code` (Pro) hanya diizinkan bila lisensi Pro DAN pengaturan tidak mematikannya (aturan sama dengan pipeline AI). */
export const allowCodeFor = (services: McpServices): boolean => services.entitlements().pro && services.settings().ai.codeScenes === 'auto';

const WORKFLOW = `# How to make a video with Gerak Studio (tool order)
1. gerak_guide (with themeId + aspect) — read the authoring guide for that theme and canvas.
2. gerak_create_project — one project per video.
3. For each scene: gerak_search_library (props, scene kits, icons) → optionally gerak_import_svg for bespoke studio-grade SVGs →
   gerak_apply_recipe (fast safe-area scaffold) OR gerak_write_scene (full custom control) →
   gerak_preview_frames (LOOK at the PNG frames and judge composition, object craft, depth, readability, motion) →
   gerak_edit_scene to fix what is weak.
4. gerak_audio — check "list" first; attach built-in CC0 music & SFX, and optionally run "generate_voice" + "captions" if TTS is configured.
5. gerak_render when every scene looks good. The result is a normal Gerak project: the user can open it in Gerak Studio to edit visually.
Other tools: gerak_list_projects, gerak_get_project, gerak_delete_scene, gerak_reorder_scenes.`;

const MCP_NOTES = `# Notes for this channel (they override anything above that says otherwise)
- Pass the scene object as the \`scene\` argument of gerak_write_scene; one scene per call. Do NOT include id, storyboardId, generatedBy or validation.
  The scene length comes from \`storyboard.durationSec\`, not from the scene object.
- Or use gerak_apply_recipe for instant safe-area layouts from the 12 recipes (supports \`{ "assetId": "..." }\` from gerak_import_svg in any prop slot).
- There is no illustrator model here: never use \`source.request\`. Use a \`libraryId\` from gerak_search_library, or draw a studio-grade SVG yourself,
  import it with gerak_import_svg and reference the returned \`assetId\`.
- Every tool error is written for you to act on: read it, fix the input, call again. Nothing is saved when a write fails.
- Audio: built-in CC0 music and SFX are always available via gerak_audio. Never promise AI voiceover before checking gerak_audio with action "list" (ttsConfigured).`;

function overview(): string {
  const themes = listThemes().map((t) => `- ${t.id}: ${t.name.en} — ${t.description.en}`);
  const aspects = ASPECTS.map((a) => {
    const s = createEmptyProject({ title: 'x', aspect: a, themeId: 'flat-2d', id: 'x', seed: 1 }).settings;
    return `- ${a} (${s.width}×${s.height}, ${s.fps} fps)`;
  });
  return `${WORKFLOW}\n\n# Themes (pass one as themeId)\n${themes.join('\n')}\n\n# Aspect ratios (pass one as aspect)\n${aspects.join('\n')}\n\nCall gerak_guide again with themeId and aspect to get the full authoring guide.`;
}

export function buildGuideText(themeId: string, aspect: VideoAspect, allowCode: boolean): string {
  const project: ProjectDocumentData = createEmptyProject({ title: 'guide', aspect, themeId: themeId as ProjectDocumentData['settings']['themeId'], id: 'guide', seed: 1 });
  const { width, height, fps } = project.settings;
  const block = buildSceneSystemBlock({ width, height, fps, aspect }, promptThemeOf(project), allowCode);
  return `${WORKFLOW}\n\n# Authoring guide: theme ${themeId}, ${aspect} (${width}×${height} @ ${fps} fps)\n\n${block}\n\n${MCP_NOTES}`;
}

const input = z.object({
  themeId: z.string().optional().describe('Theme id (see the overview). Omit to get the overview.'),
  aspect: z.enum(ASPECTS).optional().describe('Aspect ratio. Defaults to 9:16 when themeId is given.'),
});

export const guideTool: McpTool<typeof input> = {
  name: 'gerak_guide',
  description:
    'START HERE. Without arguments: the workflow, the list of themes and aspect ratios. With themeId (+ aspect): the full authoring guide for scenes — element catalog, animation presets, easings, recipes, quality and rhythm rules, and the theme\'s art direction. Read it before writing scenes.',
  input,
  async run({ themeId, aspect }, { services }) {
    if (themeId === undefined) return ok(overview());
    if (!listThemes().some((t) => t.id === themeId)) {
      return fail(`Unknown themeId "${themeId}". Valid theme ids: ${listThemes().map((t) => t.id).join(', ')}.`);
    }
    return ok(buildGuideText(themeId, aspect ?? '9:16', allowCodeFor(services)));
  },
};
