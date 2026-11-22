import { createAIFetch, resolveAIMode } from '@gerak/ai';

export interface AIFetchEnv {
  env: Record<string, string | undefined>;
  /** Build terpaket mengabaikan AI_RECORD/AI_REPLAY: pengguna tidak boleh mengaktifkan replay lewat variabel lingkungan. */
  packaged: boolean;
  /** Folder fixture bawaan (repo: `tests/fixtures/ai`). */
  defaultDir: string;
}

/** `fetch` untuk adapter AI: rekam/putar ulang bila diminta (hanya non-produksi), selain itu `undefined` = fetch asli. */
export function resolveAIFetch({ env, packaged, defaultDir }: AIFetchEnv): typeof fetch | undefined {
  if (packaged) return undefined;
  const mode = resolveAIMode(env);
  if (mode === 'live') return undefined;
  return createAIFetch({ mode, dir: env['GERAK_AI_FIXTURES'] || defaultDir });
}
