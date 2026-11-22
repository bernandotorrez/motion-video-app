import type { SceneData, SceneElementData } from '@gerak/scene-spec';
import { isUserLibraryId, USER_LIBRARY_PREFIX } from '../library/user';

export interface UserLibraryRefOptions {
  /** SVG milik pengguna menurut id (`user/...`); `undefined` bila sudah dihapus dari pustaka. */
  svgOf: (id: string) => Promise<string | undefined>;
  /** Menyimpan SVG sebagai aset proyek; mengembalikan id aset (`undefined` = gagal). */
  register: (name: string, svg: string) => Promise<{ assetId: string } | undefined>;
}

export interface UserLibraryRefResult {
  scene: SceneData;
  warnings: string[];
  resolved: number;
}

type Illustration = Extract<SceneElementData, { type: 'illustration' }>;
const isUserRef = (el: SceneElementData): el is Illustration & { source: { libraryId: string } } =>
  el.type === 'illustration' && 'libraryId' in el.source && isUserLibraryId(el.source.libraryId);

function collect(elements: readonly SceneElementData[], into: (Illustration & { source: { libraryId: string } })[] = []) {
  for (const el of elements) {
    if (isUserRef(el)) into.push(el);
    if (el.type === 'group') collect(el.children, into);
  }
  return into;
}

/**
 * Prop Pustaka Saya (`libraryId: "user/..."`) tidak dikenal engine/render: SVG-nya disalin ke proyek sebagai aset dan
 * elemen dialihkan ke `{assetId}`. Proyek jadi mandiri (bisa dipindah/dibagikan tanpa pustaka pemiliknya). Id yang sudah
 * dihapus dari pustaka dibiarkan dan diberi peringatan, bukan diganti diam-diam.
 */
export async function resolveUserLibraryRefs(scene: SceneData, options: UserLibraryRefOptions): Promise<UserLibraryRefResult> {
  const refs = collect(scene.elements);
  if (refs.length === 0) return { scene, warnings: [], resolved: 0 };
  const byId = new Map<string, { assetId: string } | undefined>();
  const warnings: string[] = [];
  for (const id of new Set(refs.map((r) => r.source.libraryId))) {
    const svg = await options.svgOf(id);
    if (svg === undefined) {
      warnings.push(`prop Pustaka Saya "${id}" tidak ditemukan (sudah dihapus?)`);
      byId.set(id, undefined);
      continue;
    }
    const saved = await options.register(`${id.slice(USER_LIBRARY_PREFIX.length)}.svg`, svg);
    if (!saved) warnings.push(`prop Pustaka Saya "${id}" gagal disalin ke proyek`);
    byId.set(id, saved);
  }
  let resolved = 0;
  const patch = (elements: readonly SceneElementData[]): SceneElementData[] =>
    elements.map((el) => {
      if (isUserRef(el)) {
        const asset = byId.get(el.source.libraryId);
        if (asset) {
          resolved += 1;
          return { ...el, source: { assetId: asset.assetId } } as SceneElementData;
        }
        return el;
      }
      if (el.type === 'group') return { ...el, children: patch(el.children) } as SceneElementData;
      return el;
    });
  const elements = patch(scene.elements);
  return { scene: resolved > 0 ? { ...scene, elements } : scene, warnings, resolved };
}
