import type { SceneElementData } from '@gerak/scene-spec';

const walk = (els: readonly SceneElementData[], visit: (el: SceneElementData) => void): void => {
  for (const el of els) {
    visit(el);
    if (el.type === 'group') walk(el.children, visit);
  }
};

/** Elemen yang cocok dengan `pred`, termasuk di dalam grup. */
export function findElements(els: readonly SceneElementData[], pred: (el: SceneElementData) => boolean): SceneElementData[] {
  const out: SceneElementData[] = [];
  walk(els, (el) => pred(el) && out.push(el));
  return out;
}

/**
 * `illustration` ber-`source.request` meminta gambar dari ilustrator AI, yang tidak ada di saluran Claude Code: hasilnya hanya kotak
 * "belum digambar" di pratinjau dan MP4. Mengembalikan pesan penolakan, atau `undefined` bila tidak ada.
 */
export function illustrationRequestProblem(els: readonly SceneElementData[]): string | undefined {
  const bad = findElements(els, (e) => e.type === 'illustration' && 'request' in e.source);
  if (bad.length === 0) return undefined;
  return `Element(s) ${bad.map((e) => `"${e.id}"`).join(', ')} use source.request, but there is no illustrator in this channel. Instead: use a libraryId from gerak_search_library, or draw an SVG yourself, add it with gerak_import_svg and set source to { "assetId": "<returned id>" }. Nothing was saved.`;
}
