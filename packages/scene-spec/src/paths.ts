/**
 * Path dokumen. Dua bentuk (RFC 6901 JSON Pointer):
 *  - indeks   : `/scenes/0/elements/2/style/size`
 *  - berbasis ID: `/scenes/@s1/elements/@title/style/size` (stabil untuk AI; docs/03 §6)
 * Selector `@id` hanya berlaku pada array objek yang punya properti `id`.
 */
const esc = (s: string) => s.replace(/~/g, '~0').replace(/\//g, '~1');
const unesc = (s: string) => s.replace(/~1/g, '/').replace(/~0/g, '~');

export const toPointer = (path: ReadonlyArray<PropertyKey>): string =>
  path.length === 0 ? '' : '/' + path.map((p) => esc(String(p))).join('/');

export const splitPointer = (pointer: string): string[] =>
  pointer === '' ? [] : pointer.slice(1).split('/').map(unesc);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Mengubah path indeks menjadi path berbasis ID bila memungkinkan (sisanya dibiarkan). */
export function toIdPath(doc: unknown, pointer: string): string {
  const out: string[] = [];
  let cur: unknown = doc;
  for (const seg of splitPointer(pointer)) {
    if (Array.isArray(cur) && /^\d+$/.test(seg)) {
      const item: unknown = cur[Number(seg)];
      const id = isObject(item) ? item['id'] : undefined;
      out.push(typeof id === 'string' ? `@${id}` : seg);
      cur = item;
    } else {
      out.push(seg);
      cur = Array.isArray(cur) ? cur[Number(seg)] : isObject(cur) ? cur[seg] : undefined;
    }
  }
  return out.length === 0 ? '' : '/' + out.map(esc).join('/');
}

export type ResolveResult = { ok: true; pointer: string } | { ok: false; error: string };

/** Mengubah path berbasis ID menjadi path indeks. Menolak ID yang tidak ditemukan (bukan menebak). */
export function resolveIdPath(doc: unknown, idPointer: string): ResolveResult {
  const out: string[] = [];
  let cur: unknown = doc;
  for (const seg of splitPointer(idPointer)) {
    if (seg.startsWith('@')) {
      if (!Array.isArray(cur)) return { ok: false, error: `Selector ${seg} dipakai pada sesuatu yang bukan array` };
      const id = seg.slice(1);
      const index = cur.findIndex((item) => isObject(item) && item['id'] === id);
      if (index < 0) return { ok: false, error: `ID tidak ditemukan: ${id}` };
      out.push(String(index));
      cur = cur[index];
    } else {
      out.push(seg);
      cur = Array.isArray(cur) ? (seg === '-' ? undefined : cur[Number(seg)]) : isObject(cur) ? cur[seg] : undefined;
    }
  }
  return { ok: true, pointer: out.length === 0 ? '' : '/' + out.map(esc).join('/') };
}
