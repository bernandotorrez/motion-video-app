import { z } from 'zod';

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Menjelaskan skema Zod sebagai teks ringkas untuk prompt (katalog elemen/preset yang SELALU sinkron dengan
 * skema, karena dihasilkan darinya). Contoh: `text: { text: string(1..2000), style: {...}, split?: none|word|char|line }`.
 */
export function describeSchema(schema: z.ZodType, options: { maxDepth?: number } = {}): string {
  const root = z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'input', unrepresentable: 'any', cycles: 'throw', reused: 'inline' }) as Json;
  return render(root, { root, maxDepth: options.maxDepth ?? 3, aliasOf: new Map(), defining: undefined, jsonKey: (n) => JSON.stringify(n) }, 0);
}

interface Ctx {
  root: Json;
  maxDepth: number;
  aliasOf: Map<string, string>;
  /** Alias yang sedang didefinisikan: tidak boleh diganti namanya sendiri. */
  defining: string | undefined;
  jsonKey: (n: Json) => string;
}

function range(node: Json, lo: string, hi: string): string {
  const a = node[lo];
  const b = node[hi];
  if (a === undefined && b === undefined) return '';
  return `(${a ?? ''}..${b ?? ''})`;
}

function render(node: unknown, ctx: Ctx, depth: number): string {
  if (!isObj(node)) return 'any';
  if (isObj(node['properties']) && ctx.aliasOf.size > 0) {
    const name = ctx.aliasOf.get(ctx.jsonKey(node));
    if (name !== undefined && name !== ctx.defining) return name;
  }
  if ('const' in node) return JSON.stringify(node['const']);
  if (Array.isArray(node['enum'])) return (node['enum'] as unknown[]).map((v) => String(v)).join('|');
  const union = (node['anyOf'] ?? node['oneOf']) as unknown[] | undefined;
  if (union) return [...new Set(union.map((u) => render(u, ctx, depth)))].join(' | ');
  if (Array.isArray(node['allOf'])) return (node['allOf'] as unknown[]).map((u) => render(u, ctx, depth)).join(' & ');

  if (Array.isArray(node['type'])) return (node['type'] as string[]).map((t) => render({ ...node, type: t }, ctx, depth)).join(' | ');
  switch (node['type']) {
    case 'string': {
      const pattern = typeof node['pattern'] === 'string' && /^\^?#?\[/.test(node['pattern']) && String(node['pattern']).includes('0-9A-Fa-f') ? 'color' : '';
      return pattern || `string${range(node, 'minLength', 'maxLength')}`;
    }
    case 'number':
    case 'integer':
      return `${node['type'] === 'integer' ? 'int' : 'number'}${range(node, 'minimum', 'maximum')}`;
    case 'boolean':
      return 'boolean';
    case 'null':
      return 'null';
    case 'array': {
      if (Array.isArray(node['prefixItems'])) return `[${(node['prefixItems'] as unknown[]).map((i) => render(i, ctx, depth + 1)).join(', ')}]`;
      const item = render(node['items'], ctx, depth + 1);
      return `${item.includes(' ') || item.includes('|') ? `(${item})` : item}[]${range(node, 'minItems', 'maxItems')}`;
    }
    case 'object': {
      const props = isObj(node['properties']) ? node['properties'] : undefined;
      if (props) {
        if (depth >= ctx.maxDepth) return '{…}';
        const required = new Set(Array.isArray(node['required']) ? (node['required'] as string[]) : []);
        const parts = Object.entries(props).map(([k, v]) => `${k}${required.has(k) ? '' : '?'}: ${render(v, ctx, depth + 1)}`);
        return `{ ${parts.join(', ')} }`;
      }
      if (isObj(node['additionalProperties'])) return `Record<string, ${render(node['additionalProperties'], ctx, depth + 1)}>`;
      return 'object';
    }
    default:
      return 'any';
  }
}

export interface UnionDoc {
  /** Definisi tipe bersama yang muncul ≥ 2 kali (mis. `Animation`, `Transform`), ditulis sekali. */
  types: string[];
  /** Kolom yang identik di SEMUA anggota (id, name, from, transform, enter, …). */
  common: string;
  /** Satu baris per anggota: kolom khususnya saja. */
  members: string[];
}

const MIN_ALIAS_JSON_LENGTH = 300;

/**
 * Union diskriminan (mis. elemen adegan) → dokumentasi ringkas. Tanpa pemadatan tiap elemen mengulang
 * `transform`/`enter`/`exit`/daftar preset (±60 KB). Objek identik yang berulang (dikenali dari JSON Schema-nya,
 * bukan dari teks hasil render) diberi nama dan ditulis sekali; kolom yang sama di semua anggota dipisah sebagai
 * `common`. Hasilnya muat di blok system yang di-cache.
 */
export function describeUnion(
  schema: z.ZodType,
  options: { key?: string; maxDepth?: number; aliasHints?: Record<string, string>; /** `"<tag>.<field>"` → teks pengganti (mis. anak grup). */ overrides?: Record<string, string> } = {},
): UnionDoc {
  const key = options.key ?? 'type';
  const maxDepth = options.maxDepth ?? 3;
  const root = z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'input', unrepresentable: 'any', cycles: 'throw', reused: 'inline' }) as Json;
  const raw = (root['oneOf'] ?? root['anyOf']) as Json[] | undefined;
  if (!raw) throw new Error('Skema bukan union');

  // 1) Hitung kemunculan tiap objek berstruktur (kunci = JSON-nya), di semua kedalaman.
  const counts = new Map<string, { count: number; hint: string; node: Json }>();
  const keyOf = new WeakMap<object, string>();
  const jsonKey = (n: Json): string => keyOf.get(n) ?? (keyOf.set(n, JSON.stringify(n)), keyOf.get(n)!);
  const walk = (node: unknown, hint: string): void => {
    if (!isObj(node)) return;
    if (isObj(node['properties'])) {
      const k = jsonKey(node);
      if (k.length >= MIN_ALIAS_JSON_LENGTH) {
        const c = counts.get(k);
        counts.set(k, { count: (c?.count ?? 0) + 1, hint: c?.hint ?? hint, node });
      }
      for (const [name, child] of Object.entries(node['properties'])) walk(child, name);
    }
    for (const part of [node['items'], ...(Array.isArray(node['anyOf']) ? node['anyOf'] : []), ...(Array.isArray(node['oneOf']) ? node['oneOf'] : []), ...(Array.isArray(node['allOf']) ? node['allOf'] : [])]) walk(part, hint);
  };
  // Hanya kolom anggota yang dihitung (bukan objek anggota itu sendiri), kecuali kolom yang diganti (`overrides`).
  for (const m of raw) {
    const props = isObj(m['properties']) ? m['properties'] : {};
    const tag = isObj(props[key]) ? String((props[key] as Json)['const'] ?? '?') : '?';
    for (const [name, child] of Object.entries(props)) {
      if (name === key || options.overrides?.[`${tag}.${name}`] !== undefined) continue;
      walk(child, `${tag}.${name}`);
    }
  }

  const used = new Set<string>();
  const aliasOf = new Map<string, string>();
  const nodeOf = new Map<string, Json>();
  for (const [k, c] of [...counts.entries()].filter(([, c]) => c.count >= 2).sort((a, b) => b[0].length - a[0].length)) {
    const last = c.hint.split('.').at(-1)!;
    let name = options.aliasHints?.[c.hint] ?? last.charAt(0).toUpperCase() + last.slice(1);
    while (used.has(name)) name += '2';
    used.add(name);
    aliasOf.set(k, name);
    nodeOf.set(name, c.node);
  }

  // 2) Render dengan alias; definisi alias dirender penuh (tanpa mengganti dirinya sendiri).
  const ctx: Ctx = { root, maxDepth, aliasOf, defining: undefined, jsonKey };
  const types = [...nodeOf.entries()].map(([name, node]) => `${name} = ${render(node, { ...ctx, defining: name }, 0)}`);

  interface Field { name: string; optional: boolean; text: string }
  const members = raw.map((m) => {
    const props = isObj(m['properties']) ? m['properties'] : {};
    const required = new Set(Array.isArray(m['required']) ? (m['required'] as string[]) : []);
    const tag = isObj(props[key]) ? String((props[key] as Json)['const'] ?? '?') : '?';
    const fields: Field[] = Object.entries(props)
      .filter(([k]) => k !== key)
      .map(([k, v]) => ({ name: k, optional: !required.has(k), text: options.overrides?.[`${tag}.${k}`] ?? render(v, ctx, 1) }));
    return { tag, fields };
  });

  const first = members[0]!.fields;
  const common = first.filter((f) => members.every((m) => m.fields.some((g) => g.name === f.name && g.text === f.text && g.optional === f.optional)));
  const commonNames = new Set(common.map((f) => f.name));
  const fmt = (f: Field) => `${f.name}${f.optional ? '?' : ''}: ${f.text}`;

  return {
    types,
    common: common.map(fmt).join(', '),
    members: members.map((m) => `${m.tag}: { ${m.fields.filter((f) => !commonNames.has(f.name)).map(fmt).join(', ')} }`),
  };
}
