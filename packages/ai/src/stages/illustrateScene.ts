import type { SceneData, SceneElementData } from '@gerak/scene-spec';
import type { LibraryIndex } from '../library/search';
import type { QualityMode } from '../models';
import type { LLMProvider, Usage } from '../providers/types';
import type { PromptTheme } from '../prompts/types';
import { illustrateAll, type IllustrateBatchItem, type IllustrationCache, type IllustrationRecord } from './illustrate';

export interface IllustrateSceneOptions {
  theme: PromptTheme;
  styleGuide: string;
  examples?: readonly string[];
  mode?: QualityMode;
  model?: string;
  maxQuality?: boolean;
  cache?: IllustrationCache;
  library?: LibraryIndex;
  signal?: AbortSignal;
  /**
   * Menyimpan SVG hasil gambar sebagai aset proyek (main: `assetService.importBytes`) dan mengembalikan id aset.
   * `undefined` = gagal disimpan; elemen dibiarkan dengan permintaannya dan diberi peringatan.
   */
  register: (name: string, record: IllustrationRecord) => Promise<{ assetId: string } | undefined>;
}

export interface IllustrateSceneResult {
  scene: SceneData;
  /** Peringatan berbahasa Indonesia untuk `validation.warnings` adegan. */
  warnings: string[];
  usage: Usage;
  drawn: number;
  cached: number;
  fallbacks: number;
  failures: number;
}

type Illustration = Extract<SceneElementData, { type: 'illustration' }>;
const isRequest = (el: SceneElementData): el is Illustration & { source: { request: string } } => el.type === 'illustration' && 'request' in el.source;

function collect(elements: readonly SceneElementData[], into: Illustration[] = []): Illustration[] {
  for (const el of elements) {
    if (isRequest(el)) into.push(el);
    if (el.type === 'group') collect(el.children, into);
  }
  return into;
}

const aspectOf = (el: Illustration): number | undefined => {
  const { width, height } = el.transform;
  return width && height ? Math.round((width / height) * 100) / 100 : undefined;
};

/**
 * Menyelesaikan semua `illustration.source.request` di sebuah adegan lewat Stage ILLUSTRATE: permintaan yang sama
 * (di adegan ini maupun yang lalu, lewat cache) digambar sekali. Hasil: `{assetId}` (digambar), `{libraryId}` (fallback
 * pustaka), atau permintaan dibiarkan (gagal) dengan peringatan. Adegan masukan tidak diubah.
 */
export async function resolveIllustrationRequests(provider: LLMProvider, scene: SceneData, options: IllustrateSceneOptions): Promise<IllustrateSceneResult> {
  const requests = collect(scene.elements);
  const empty: IllustrateSceneResult = { scene, warnings: [], usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, drawn: 0, cached: 0, fallbacks: 0, failures: 0 };
  if (requests.length === 0) return empty;

  const items: IllustrateBatchItem[] = requests.map((el) => ({
    ref: el.id,
    input: {
      description: (el.source as { request: string }).request,
      parts: [...new Set((el.partMotion ?? []).map((p) => p.part))],
      aspect: aspectOf(el),
      theme: options.theme,
      styleGuide: options.styleGuide,
      examples: options.examples ?? [],
      ...(options.mode ? { mode: options.mode } : {}),
      ...(options.model ? { model: options.model } : {}),
      ...(options.maxQuality ? { maxQuality: true } : {}),
    },
  }));
  const results = await illustrateAll(provider, items, {
    ...(options.cache ? { cache: options.cache } : {}),
    ...(options.library ? { library: options.library } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  });

  const patches = new Map<string, Illustration['source']>();
  const out = { ...empty, warnings: [] as string[] };
  let usage: Usage = { ...empty.usage };
  // Satu aset per gambar unik (elemen yang meminta hal sama berbagi id aset).
  const assetByKey = new Map<string, { assetId: string } | undefined>();
  for (const el of requests) {
    const r = results.get(el.id);
    if (!r) continue;
    usage = { input: usage.input + r.usage.input, output: usage.output + r.usage.output, cacheRead: (usage.cacheRead ?? 0) + (r.usage.cacheRead ?? 0), cacheWrite: (usage.cacheWrite ?? 0) + (r.usage.cacheWrite ?? 0) };
    const label = (el.source as { request: string }).request.slice(0, 50);
    if (r.status === 'ok') {
      if (!assetByKey.has(r.key)) assetByKey.set(r.key, await options.register(`ai-${r.key}.svg`, r.illustration));
      const asset = assetByKey.get(r.key);
      if (asset) {
        patches.set(el.id, { assetId: asset.assetId });
        if (r.cached) out.cached += 1;
        else out.drawn += 1;
        for (const w of r.warnings) out.warnings.push(`ilustrasi "${label}": ${w}`);
      } else {
        out.failures += 1;
        out.warnings.push(`ilustrasi "${label}" digambar tetapi gagal disimpan sebagai aset proyek`);
      }
    } else if (r.status === 'fallback') {
      patches.set(el.id, { libraryId: r.libraryId });
      out.fallbacks += 1;
      out.warnings.push(r.warning);
    } else if (r.status === 'failed') {
      out.failures += 1;
      out.warnings.push(`ilustrasi "${label}" gagal dibuat dan belum ada gambarnya`);
    }
  }
  out.usage = usage;
  if (patches.size === 0) return out;

  const patch = (elements: readonly SceneElementData[]): SceneElementData[] =>
    elements.map((el) => {
      if (el.type === 'illustration' && patches.has(el.id)) return { ...el, source: patches.get(el.id)! } as SceneElementData;
      if (el.type === 'group') return { ...el, children: patch(el.children) } as SceneElementData;
      return el;
    });
  return { ...out, scene: { ...scene, elements: patch(scene.elements) } };
}
