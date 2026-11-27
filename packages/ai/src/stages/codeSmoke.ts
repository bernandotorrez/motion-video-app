import type { CodeElementData, SceneData, SceneElementData } from '@gerak/scene-spec';

/**
 * Uji asap runtime elemen `code` (spec custom-code-scene §5.4). Pelaksananya (jendela tersembunyi + sandbox) ada di main
 * dan DISUNTIKKAN, karena paket ai tidak boleh menyentuh electron.
 */
export type CodeSmokeTester = (scene: SceneData, element: CodeElementData, fps: number) => Promise<{ ok: true } | { ok: false; phase: 'compile' | 'draw' | 'determinism' | 'timeout'; message: string }>;

export interface CodeSmokeFailure {
  elementId: string;
  phase: string;
  message: string;
}

const codeOf = (scene: Pick<SceneData, 'elements'>): CodeElementData | undefined => {
  const find = (els: readonly SceneElementData[]): CodeElementData | undefined => {
    for (const e of els) {
      if (e.type === 'code') return e;
      if (e.type === 'group') {
        const hit = find(e.children);
        if (hit) return hit;
      }
    }
    return undefined;
  };
  return find(scene.elements);
};
export const sceneHasCode = (scene: Pick<SceneData, 'elements'>): boolean => codeOf(scene) !== undefined;

export async function applyCodeSmoke(scene: SceneData, tester: CodeSmokeTester | undefined, fps: number): Promise<{ scene: SceneData; failure?: CodeSmokeFailure }> {
  const el = codeOf(scene);
  if (!tester || !el) return { scene };
  const r = await tester(scene, el, fps);
  return r.ok ? { scene } : { scene, failure: { elementId: el.id, phase: r.phase, message: r.message } };
}

/** Elemen code → ilustrasi `source.request` (jalur AI Illustrator) dengan id/waktu/posisi/depth yang sama. */
export function replaceCodeWithIllustration(scene: SceneData, elementId: string): SceneData {
  const swap = (els: readonly SceneElementData[]): SceneElementData[] =>
    els.map((e) => {
      if (e.type === 'group') return { ...e, children: swap(e.children) };
      if (e.type !== 'code' || e.id !== elementId) return e;
      const { id, name, from, duration, transform, depth, enter, exit, emphasis, a11yLabel } = e;
      return {
        id, name, from, transform, type: 'illustration', source: { request: (a11yLabel ?? name).slice(0, 300).padEnd(3, '.') },
        ...(duration !== undefined ? { duration } : {}), ...(depth !== undefined ? { depth } : {}),
        ...(enter ? { enter } : {}), ...(exit ? { exit } : {}), ...(emphasis ? { emphasis } : {}),
        ...(a11yLabel ? { a11yLabel } : {}),
      };
    });
  return { ...scene, elements: swap(scene.elements) };
}

/** Semua elemen code → ilustrasi (dipakai saat elemen code tidak diizinkan). */
export function replaceAllCode(scene: SceneData): SceneData {
  let out = scene;
  for (let el = codeOf(out); el; el = codeOf(out)) out = replaceCodeWithIllustration(out, el.id);
  return out;
}

export const withWarning = (scene: SceneData, warning: string): SceneData => ({ ...scene, validation: { warnings: [...(scene.validation?.warnings ?? []), warning].slice(0, 50) } });
