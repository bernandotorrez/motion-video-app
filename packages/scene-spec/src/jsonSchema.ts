import { z } from 'zod';

export type LLMProvider = 'anthropic' | 'google';
export type JsonSchema = { [key: string]: unknown };

/**
 * Kata kunci yang dibuang per penyedia. Anthropic (structured outputs): tanpa constraint angka/string/array,
 * tanpa skema rekursif, `additionalProperties` wajib false. Gemini (`responseJsonSchema`, JSON Schema penuh
 * dengan `$defs`/`$ref`): batas kompleksitas tidak dipublikasikan ("too many states for serving"), jadi
 * profilnya dibuat sama konservatifnya; adapter dapat memisahkan profil setelah diuji (T-040/T-051).
 * Sengaja TIDAK meng-inline `$ref` untuk Gemini: hasil inline 425 KB vs 35 KB dengan `$ref`.
 */
const COMMON_STRIP = [
  '$schema', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minLength',
  'maxLength', 'pattern', 'minItems', 'maxItems', 'uniqueItems', 'propertyNames',
];
const STRIP: Record<LLMProvider, ReadonlySet<string>> = {
  anthropic: new Set(COMMON_STRIP),
  google: new Set(COMMON_STRIP),
};
const ALLOWED_FORMATS = new Set(['date-time', 'time', 'date', 'duration', 'email', 'hostname', 'uri', 'ipv4', 'ipv6', 'uuid']);

const isObj = (v: unknown): v is JsonSchema => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Constraint yang dibuang tidak hilang: dipindah ke `description` agar model tetap tahu batasnya. */
function constraintNote(node: JsonSchema, removed: Set<string>): string {
  const parts: string[] = [];
  const num = (k: string) => (typeof node[k] === 'number' ? (node[k] as number) : undefined);
  const range = (lo: number | undefined, hi: number | undefined, unit: string) => {
    if (lo !== undefined && hi !== undefined) parts.push(`${unit} ${lo}–${hi}`);
    else if (lo !== undefined) parts.push(`${unit} ≥ ${lo}`);
    else if (hi !== undefined) parts.push(`${unit} ≤ ${hi}`);
  };
  if (removed.has('minimum') || removed.has('maximum')) range(num('minimum'), num('maximum'), 'nilai');
  if (removed.has('minLength') || removed.has('maxLength')) range(num('minLength'), num('maxLength'), 'panjang');
  if (removed.has('minItems') || removed.has('maxItems')) range(num('minItems'), num('maxItems'), 'jumlah item');
  return parts.join(', ');
}

function transformTuplePrefixItems(prefixItems: unknown[], provider: LLMProvider): JsonSchema {
  const transformed = prefixItems.map((item) => transform(item, provider));
  const seen = new Set<string>();
  const unique: unknown[] = [];
  for (const item of transformed) {
    const key = JSON.stringify(item);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }
  return unique.length === 1 ? (unique[0] as JsonSchema) : { anyOf: unique };
}

function transform(node: unknown, provider: LLMProvider): unknown {
  if (Array.isArray(node)) return node.map((n) => transform(n, provider));
  if (!isObj(node)) return node;

  const strip = STRIP[provider];
  const out: JsonSchema = {};
  const removed = new Set<string>();
  const hasPrefixTuple = node['type'] === 'array' && Array.isArray(node['prefixItems']);
  for (const [key, value] of Object.entries(node)) {
    if (strip.has(key)) {
      removed.add(key);
      continue;
    }
    if (key === 'format' && !ALLOWED_FORMATS.has(String(value))) {
      removed.add(key);
      continue;
    }
    if (hasPrefixTuple && (key === 'prefixItems' || (key === 'items' && typeof value === 'boolean'))) {
      continue;
    }
    // Zod v4 memetakan discriminatedUnion menjadi `oneOf`, sedangkan Anthropic structured outputs hanya menerima `anyOf`.
    if (key === 'oneOf') {
      out['anyOf'] = transform(value, provider);
      continue;
    }
    // Zod v4 memetakan union primitif (`number | string`) ke array `type`; konversi ke `anyOf` agar portabel.
    if (key === 'type' && Array.isArray(value)) {
      out['anyOf'] = value.map((t) => ({ type: t }));
      continue;
    }
    // `properties`/`$defs` adalah peta nama → skema; sisanya skema atau nilai biasa.
    out[key] = key === 'properties' || key === '$defs' || key === 'definitions'
      ? Object.fromEntries(Object.entries(value as JsonSchema).map(([k, v]) => [k, transform(v, provider)]))
      : transform(value, provider);
  }
  if (hasPrefixTuple) {
    out['items'] = transformTuplePrefixItems(node['prefixItems'] as unknown[], provider);
  }
  if (out['type'] === 'object' && out['properties'] !== undefined) out['additionalProperties'] = false;
  const note = constraintNote(node, removed);
  if (note) out['description'] = out['description'] ? `${String(out['description'])} (${note})` : note;
  return out;
}

/**
 * Skema Zod → JSON Schema untuk structured output LLM. Melempar bila skema rekursif (`cycles: 'throw'`):
 * pakai varian non-rekursif (mis. `LLMScene`).
 */
export function toLLMJsonSchema(schema: z.ZodType, provider: LLMProvider): JsonSchema {
  const raw = z.toJSONSchema(schema, {
    target: 'draft-2020-12',
    io: 'input',
    unrepresentable: 'any',
    cycles: 'throw',
    reused: 'ref',
  }) as JsonSchema;
  return transform(raw, provider) as JsonSchema;
}
