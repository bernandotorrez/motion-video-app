import { autoFixDocument, iconKeySet, resolveUserLibraryRefs } from '@gerak/ai';
import { formatIssuesForLLM, RECIPE_IDS, secToFrames, validateDocument, type AssetRefData, type SceneData, type SceneElementData, type StoryboardSceneData } from '@gerak/scene-spec';
import { buildRecipeScene, makeContext, toRecipeTheme } from '@gerak/themes';
import { z } from 'zod';
import { applySceneToProject } from '../../scenes/persistScene';
import { buildSceneContext } from '../../scenes/sceneContext';
import { ensureSessionSnapshot } from '../sessionSnapshot';
import type { McpTool } from '../types';
import { fail, isFailure, okJson, openProjectOrFail } from './common';

const ASSET_SENTINEL = '__mcp_asset__:';

const input = z.object({
  projectId: z.string().min(1).describe('Project id.'),
  sceneId: z.string().min(1).optional().describe('Replace an existing scene (keeps id & position). Omit to add a new scene.'),
  position: z.number().int().min(0).optional().describe('Insert index for a new scene (default: end).'),
  recipe: z.enum(RECIPE_IDS).describe('One of the 12 built-in studio recipes.'),
  slots: z
    .record(z.string(), z.unknown())
    .describe('Recipe slot values (see gerak_guide RECIPES). Any prop slot accepts { "libraryId": "..." } OR { "assetId": "..." } from gerak_import_svg.'),
  storyboard: z.object({
    title: z.string().min(1).max(80),
    narration: z.string().max(3000).describe('Voiceover script for this scene (used by gerak_audio generate_voice).'),
    onScreenText: z.string().max(300).optional(),
    visualIntent: z.string().min(1).max(1000),
    durationSec: z.number().min(1).max(120),
  }),
  sceneKit: z
    .object({
      kitId: z.string().min(1).max(80),
      variant: z.string().max(60).optional(),
    })
    .optional()
    .describe('Optional multi-layer parallax scene kit backdrop.'),
  lighting: z
    .object({
      preset: z.enum(['day', 'golden-hour', 'sunset', 'night-moon', 'interior-warm', 'studio']),
      direction: z.number().min(0).max(360).optional(),
    })
    .optional(),
  atmosphere: z
    .object({
      color: z.string().min(1),
      strength: z.number().min(0).max(1),
      fog: z.boolean().optional(),
    })
    .optional(),
});

/**
 * Menukar `{ assetId }` pada slot menjadi sentinel `{ libraryId: '__mcp_asset__:…' }` agar bisa melewati
 * `buildRecipeScene`, lalu memverifikasi bahwa setiap `assetId` benar-benar ada di proyek.
 */
function prepareSlots(raw: unknown, validAssetIds: Set<string>, missingAssets: string[]): unknown {
  if (Array.isArray(raw)) return raw.map((item) => prepareSlots(item, validAssetIds, missingAssets));
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    if (typeof rec['assetId'] === 'string' && Object.keys(rec).length === 1) {
      const aid = rec['assetId'];
      if (!validAssetIds.has(aid)) missingAssets.push(aid);
      return { libraryId: `${ASSET_SENTINEL}${aid}` };
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rec)) out[k] = prepareSlots(v, validAssetIds, missingAssets);
    return out;
  }
  return raw;
}

/** Mengembalikan sentinel `{ libraryId: '__mcp_asset__:…' }` menjadi `{ assetId }` pada seluruh elemen adegan. */
function restoreAssetSources(elements: readonly SceneElementData[]): SceneElementData[] {
  return elements.map((el) => {
    if (el.type === 'illustration' && 'libraryId' in el.source && el.source.libraryId.startsWith(ASSET_SENTINEL)) {
      return { ...el, source: { assetId: el.source.libraryId.slice(ASSET_SENTINEL.length) } };
    }
    if (el.type === 'group') {
      return { ...el, children: restoreAssetSources(el.children) };
    }
    return el;
  });
}

const encode = (s: string) => new TextEncoder().encode(s);

export const applyRecipeTool: McpTool<typeof input> = {
  name: 'gerak_apply_recipe',
  description:
    'Scaffold a safe-area-verified, choreographed scene from one of the 12 built-in studio recipes in one call. Supports custom SVGs via { "assetId": "..." } in any prop slot, plus optional sceneKit, lighting, and atmosphere. Returns {sceneId, recipe, durationInFrames, elementIds, warnings, fixes} so you can refine elements with gerak_edit_scene and inspect with gerak_preview_frames.',
  input,
  async run({ projectId, sceneId, position, recipe, slots, storyboard, sceneKit, lighting, atmosphere }, { services }) {
    const project = await openProjectOrFail(services, projectId);
    if (isFailure(project)) return project;

    const existing = sceneId !== undefined ? project.scenes.find((s) => s.id === sceneId) : undefined;
    if (sceneId !== undefined && !existing) {
      return fail(`Scene "${sceneId}" was not found in project "${projectId}". Scene ids: ${project.scenes.map((s) => s.id).join(', ') || '(none yet)'}.`);
    }

    const validAssetIds = new Set(project.assets.map((a) => a.id));
    const missingAssets: string[] = [];
    const preparedSlots = prepareSlots(slots, validAssetIds, missingAssets) as Record<string, unknown>;
    if (missingAssets.length > 0) {
      return fail(`Unknown assetId(s) in slots: ${missingAssets.join(', ')}. Import custom SVGs first with gerak_import_svg.`);
    }

    const storyboardId = existing?.storyboardId ?? services.newId();
    const targetSceneId = existing?.id ?? services.newId();
    const fps = project.settings.fps;
    const durationInFrames = secToFrames(storyboard.durationSec, fps);

    let built: SceneData;
    try {
      const ctx = makeContext({
        aspect: project.settings.aspect,
        durationInFrames,
        fps,
        theme: toRecipeTheme(project.settings.themeId),
      });
      built = buildRecipeScene(recipe, preparedSlots as never, ctx, {
        id: targetSceneId,
        storyboardId,
        name: storyboard.title,
      });
    } catch (e) {
      return fail(`Failed to build recipe "${recipe}" from the provided slots: ${e instanceof Error ? e.message : String(e)}`);
    }

    let scene: SceneData = {
      ...built,
      elements: restoreAssetSources(built.elements),
      ...(sceneKit ? { sceneKit } : {}),
      ...(lighting ? { lighting } : {}),
      ...(atmosphere ? { atmosphere } : {}),
      generatedBy: { provider: 'claude-code', model: `recipe:${recipe}`, at: services.now().toISOString() },
    };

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
    const assets: AssetRefData[] = [];
    const refs = await resolveUserLibraryRefs(scene, {
      svgOf: (id) => services.userLibrary.svgOf(id),
      register: async (name, svg) => {
        const out = await services.assets.importBytes(projectId, name, encode(svg));
        if (!out.ok) return undefined;
        assets.push(out.ref);
        return { assetId: out.ref.id };
      },
    });
    scene = refs.scene;

    const candidateDoc = { ...project, assets: [...project.assets, ...assets], storyboard: [entry], scenes: [scene] };
    const fixed = autoFixDocument(candidateDoc, validation);
    const finalScene = fixed.doc.scenes[0] ?? scene;
    const check = validateDocument({ ...candidateDoc, scenes: [finalScene] }, validation);
    if (!check.ok) {
      return fail(`Recipe "${recipe}" output failed validation (check slot libraryIds/sceneKit/lighting):\n${formatIssuesForLLM(check.errors)}`);
    }

    await ensureSessionSnapshot(services, projectId);
    const fresh = await services.projects.open(projectId);
    applySceneToProject(fresh, finalScene, { assets, status: 'ready', storyboard: entry, ...(existing === undefined && position !== undefined ? { position } : {}) });
    await services.projects.save(projectId, fresh);

    return okJson({
      sceneId: finalScene.id,
      recipe,
      durationInFrames: finalScene.durationInFrames,
      elementIds: finalScene.elements.map((e) => e.id),
      warnings: check.warnings.slice(0, 20).map((w) => `${w.idPath || w.path}: ${w.message}`),
      fixes: fixed.fixes.length,
    });
  },
};
