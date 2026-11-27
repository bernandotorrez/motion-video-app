import { applyCodeSmoke } from '@gerak/ai';
import type { ProjectDocumentData, SceneData, SceneElementData } from '@gerak/scene-spec';
import type { McpServices } from '../types';

export const hasCodeElement = (els: readonly SceneElementData[]): boolean => els.some((e) => e.type === 'code' || (e.type === 'group' && hasCodeElement(e.children)));

/** Menjalankan uji asap elemen code pada adegan; mengembalikan teks galat bila gagal, `undefined` bila lolos/tak ada penguji. */
export async function codeSmokeFailure(services: McpServices, project: ProjectDocumentData, scene: SceneData): Promise<string | undefined> {
  if (!hasCodeElement(scene.elements)) return undefined;
  const smoke = services.codeSmoke?.(project);
  if (!smoke) return undefined;
  try {
    const checked = await applyCodeSmoke(scene, smoke, project.settings.fps);
    if (!checked.failure) return undefined;
    return `The code element "${checked.failure.elementId}" failed its runtime check (${checked.failure.phase}): ${checked.failure.message}. Remember draw() is re-run from scratch every frame with no state. Fix the code and call again (nothing was saved).`;
  } finally {
    await smoke.close();
  }
}
