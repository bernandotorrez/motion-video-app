import { ID_LEXICON, ID_STOPWORDS } from '../icons/lexicon';
import type { LibraryItem, LibraryPart } from './types';

/** Awalan id aset Pustaka Saya; dipakai pipeline untuk mengenali aset milik pengguna. */
export const USER_LIBRARY_PREFIX = 'user/';
export const isUserLibraryId = (id: string): boolean => id.startsWith(USER_LIBRARY_PREFIX);

/** Nama bagian (`part-sail-front` → `sail-front`) dari markup SVG, urut kemunculan, tanpa duplikat. */
export function partsFromSvg(svg: string): LibraryPart[] {
  const seen = new Set<string>();
  for (const m of svg.matchAll(/\sid\s*=\s*["']part-([a-z0-9-]+)["']/g)) seen.add(m[1]!);
  return [...seen].map((id) => ({ id }));
}

const words = (text: string): string[] => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !ID_STOPWORDS.has(w));

/**
 * Tag pencarian dari deskripsi: kata aslinya (id) + padanan Inggris dari leksikon (en), sehingga prop yang dideskripsikan
 * dalam bahasa Indonesia tetap ketemu lewat "ship"/"boat", dan sebaliknya. Tag yang diisi pengguna ditambahkan di depan.
 */
export function deriveTags(description: string, extra: readonly string[] = []): { id: string[]; en: string[] } {
  const base = words(description);
  const id = new Set<string>([...extra.map((t) => t.trim().toLowerCase()).filter((t) => t.length > 0), ...base]);
  const en = new Set<string>();
  for (const w of base) for (const kw of ID_LEXICON[w] ?? []) en.add(kw);
  return { id: [...id].slice(0, 24), en: [...en].slice(0, 24) };
}

export interface UserPropMeta {
  id: string;
  description: string;
  tags: { id: string[]; en: string[] };
  parts: LibraryPart[];
}

/** Metadata Pustaka Saya → `LibraryItem` untuk indeks pencarian T-150 (tanpa tema: tersedia di semua tema). */
export function userPropToLibraryItem(meta: UserPropMeta): LibraryItem {
  return { id: meta.id, kind: 'prop', tags: meta.tags, description: meta.description, parts: meta.parts };
}
