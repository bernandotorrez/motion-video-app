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

function transform(node: unknown, provider: LLMProvider): unknown {
  if (Array.isArray(node)) return node.map((n) => transform(n, provider));
  if (!isObj(node)) return node;

  const strip = STRIP[provider];
  const out: JsonSchema = {};
  const removed = new Set<string>();
  for (const [key, value] of Object.entries(node)) {
    if (strip.has(key)) {
      removed.add(key);
      continue;
    }
    if (key === 'format' && !ALLOWED_FORMATS.has(String(value))) {
      removed.add(key);
      continue;
    }
    // `properties`/`$defs` adalah peta nama → skema; sisanya skema atau nilai biasa.
    out[key] = key === 'properties' || key === '$defs' || key === 'definitions'
      ? Object.fromEntries(Object.entries(value as JsonSchema).map(([k, v]) => [k, transform(v, provider)]))
      : transform(value, provider);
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
