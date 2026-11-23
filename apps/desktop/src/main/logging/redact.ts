/**
 * Redaksi rahasia dan isi pengguna sebelum apa pun ditulis ke log (docs/02 §9, NFR-6).
 * Dua lapis: (1) pola teks untuk key/token yang bocor di dalam string, (2) nama properti sensitif
 * pada objek (prompt, brief, narasi, key, token, …) yang nilainya dihapus seluruhnya.
 */
const MASK = '[REDACTED]';

const TEXT_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  [/sk-ant-[A-Za-z0-9_-]{4,}/g, MASK], // Anthropic
  [/sk-or-[A-Za-z0-9_-]{4,}/g, MASK], // OpenRouter
  [/\bsk-[A-Za-z0-9_-]{16,}/g, MASK], // gaya OpenAI / gateway kompatibel
  [/\bAIza[0-9A-Za-z_-]{20,}/g, MASK], // Google
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `$1 ${MASK}`],
  [/\b(authorization|x-api-key|x-goog-api-key|xi-api-key|api[-_]?key)(["']?\s*[:=]\s*["']?)[^\s"',;}]+/gi, `$1$2${MASK}`],
];

/** Nama properti yang nilainya tidak boleh masuk log sama sekali. */
const SENSITIVE_KEY = /^(api[-_]?key|authorization|cookie|token|access[-_]?token|refresh[-_]?token|secret|password|passwd|prompt|brief|narration|system|messages)$/i;

export function redactText(input: string): string {
  return TEXT_PATTERNS.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), input);
}

const MAX_DEPTH = 6;

export function redactDeep(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (typeof value === 'string') return redactText(value);
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return '[terpotong]';
  if (seen.has(value)) return '[sirkular]';
  seen.add(value);

  if (value instanceof Error) {
    const out: Record<string, unknown> = { name: value.name, message: redactText(value.message) };
    if (value.stack) out['stack'] = redactText(value.stack);
    return out;
  }
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
    return `[biner ${value.byteLength} byte]`;
  }
  if (Array.isArray(value)) return value.map((item) => redactDeep(item, depth + 1, seen));

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key) ? MASK : redactDeep(item, depth + 1, seen),
    ]),
  );
}
