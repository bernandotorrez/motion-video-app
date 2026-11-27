import type { CodeSmokeTester } from '@gerak/ai';
import type { CodeElementData, ProjectDocumentData, SceneData } from '@gerak/scene-spec';

/** Jendela render tersembunyi (render-runtime + CodeHost) yang dipakai ulang selama satu generate. */
export interface RuntimeHandle {
  load(doc: ProjectDocumentData): Promise<void>;
  seek(frame: number): Promise<void>;
  dispose(): void;
}

const RUNTIME_ERROR = /CODE_SCENE_TIMEOUT: [^(]*\((compile|draw|determinism|timeout)\): ([\s\S]*)$/;

/**
 * Penguji asap elemen code untuk pipeline AI (spec custom-code-scene §5.4): merender frame awal, tengah, dan akhir umur
 * elemen di render-runtime sungguhan; galat runtime yang dilempar render-runtime diterjemahkan ke phase + pesan.
 */
export function createCodeSmokeTester(deps: { project: ProjectDocumentData; openHiddenRuntime: () => Promise<RuntimeHandle> }): CodeSmokeTester & { close(): Promise<void> } {
  let runtime: Promise<RuntimeHandle> | undefined;
  // generateScenes menjalankan beberapa adegan paralel, tetapi satu jendela hanya punya satu dokumen dan satu galat aktif:
  // uji diserialkan (load + semua seek satu adegan tak boleh diselingi adegan lain).
  let chain: Promise<unknown> = Promise.resolve();
  const serialized = <T,>(run: () => Promise<T>): Promise<T> => {
    const next = chain.then(run, run);
    chain = next.catch(() => undefined);
    return next;
  };
  const tester = (scene: SceneData, el: CodeElementData) => serialized(() => runOne(scene, el));
  const runOne = async (scene: SceneData, el: CodeElementData) => {
    try {
      runtime ??= deps.openHiddenRuntime();
      const rt = await runtime;
      const sb = deps.project.storyboard.find((s) => s.id === scene.storyboardId);
      await rt.load({ ...deps.project, storyboard: sb ? [sb] : [], scenes: [scene] });
      const life = Math.max(1, el.duration ?? scene.durationInFrames - el.from);
      for (const f of [el.from, el.from + Math.floor(life / 2), el.from + life - 1]) await rt.seek(Math.min(scene.durationInFrames - 1, f));
      return { ok: true as const };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      const m = RUNTIME_ERROR.exec(message);
      if (m) return { ok: false as const, phase: m[1] as 'compile' | 'draw' | 'determinism' | 'timeout', message: m[2]!.trim().slice(0, 1000) };
      return { ok: false as const, phase: 'draw' as const, message: message.slice(0, 1000) };
    }
  };
  return Object.assign(tester, {
    async close() {
      await chain;
      if (!runtime) return;
      const rt = await runtime.catch(() => undefined);
      rt?.dispose();
      runtime = undefined;
    },
  });
}
