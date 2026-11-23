import { createHash } from 'node:crypto';
import { isUnsafeSvgMarkup } from '@gerak/scene-spec';
import { z } from 'zod';
import type { LibraryIndex } from '../library/search';
import { claudeModelsFor, defaultModelsFor, type QualityMode } from '../models';
import { AIError } from '../providers/errors';
import { assertAnimateContextTokens } from '../providers/probe';
import type { LLMProvider, StructuredRequest, Usage } from '../providers/types';
import { buildIllustratePrompt, type IllustratePromptInput } from '../prompts/build';

/** Naikkan bila prompt/aturan validasi berubah: cache lama tidak boleh dipakai ulang diam-diam. */
export const ILLUSTRATE_VERSION = 1;
export const ILLUSTRATION_MAX_BYTES = 40 * 1024;
export const ILLUSTRATION_MAX_NODES = 1500;
export const ILLUSTRATE_MAX_TOKENS = 14_000;
/** Percobaan pertama + satu kali gambar ulang (docs/04 Stage 3a). */
export const ILLUSTRATE_MAX_ATTEMPTS = 2;
const MAX_LITERAL_PAINT_SHARE = 0.25;

/** Keluaran skema Stage 3a: `{ svg, parts, viewBox }`. */
export const IllustrationOutput = z.object({
  viewBox: z.string().min(7).max(80),
  svg: z.string().min(20).max(80_000),
  parts: z
    .array(
      z.object({
        id: z.string().regex(/^part-[a-z0-9-]+$/),
        pivot: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
        description: z.string().max(200),
      }),
    )
    .max(24),
});
export type IllustrationOutputData = z.infer<typeof IllustrationOutput>;

// ---------- validasi (murni string: tanpa DOM, sama di main, tes, dan CI) ----------
const ALLOWED_TAGS = new Set(['svg', 'g', 'defs', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'title', 'desc']);
const TAG = /<(\/?)([a-zA-Z][\w:-]*)((?:\s[^<>]*?)?)(\/?)>/g;
const PAINT_ATTR = /\s(fill|stroke|stop-color|flood-color)\s*=\s*("([^"]*)"|'([^']*)')/g;
const PAINT_STYLE = /(?:^|[;\s"'])(fill|stroke|stop-color)\s*:\s*([^;"']+)/g;
const SAFE_PAINT = /^(none|currentcolor|transparent|inherit|url\(#[\w-]+\)|var\(--p-[a-z0-9-]+\)(\s*,.*)?)$/i;
const VAR_TOKEN = /var\(--p-([a-z0-9-]+)/gi;

export interface ValidIllustration {
  /** SVG siap pakai: atribut berkutip ganda, `viewBox` ada, pivot bagian disuntik sebagai `data-pivot`. */
  svg: string;
  viewBox: [number, number, number, number];
  parts: { id: string; pivot: [number, number]; description: string }[];
  nodes: number;
  bytes: number;
  warnings: string[];
}

export type IllustrationCheck = { ok: true; value: ValidIllustration } | { ok: false; issues: string[] };

/** Atribut berkutip tunggal → ganda (hanya di dalam tag), agar pembaca bagian di engine (`findParts`) cocok. */
function normalizeQuotes(svg: string): string {
  return svg.replace(TAG, (full, close: string, name: string, attrs: string, self: string) => {
    if (close === '/' || !attrs.includes("'")) return full;
    const fixed = attrs.replace(/(\s[\w:-]+)\s*=\s*'([^']*)'/g, (_m, key: string, value: string) => (value.includes('"') ? _m : `${key}="${value}"`));
    return `<${name}${fixed}${self}>`;
  });
}

function parseViewBox(text: string): [number, number, number, number] | undefined {
  const nums = text.trim().split(/[\s,]+/).map(Number);
  if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n))) return undefined;
  const [x, y, w, h] = nums as [number, number, number, number];
  return w > 0 && h > 0 ? [x, y, w, h] : undefined;
}

/**
 * Aturan docs/04 Stage 3a + docs/10 §5.2: aman, ≤ 40 KB / ≤ 1.500 node, hanya bentuk dasar tanpa teks/gambar, tag
 * seimbang, `viewBox` sah, semua `part-*` yang diminta ada, warna hanya dari variabel palet tema. Mengembalikan daftar
 * masalah dalam kalimat yang bisa langsung dikirim ke model untuk menggambar ulang.
 */
export function validateIllustration(output: IllustrationOutputData, options: { requiredParts: readonly string[]; paletteTokens: readonly string[]; aspect?: number | undefined }): IllustrationCheck {
  const issues: string[] = [];
  const warnings: string[] = [];
  let svg = normalizeQuotes(output.svg.trim());
  const bytes = new TextEncoder().encode(svg).length;

  if (isUnsafeSvgMarkup(svg)) issues.push('The SVG contains unsafe markup (script, event handlers, foreignObject, or external links). Remove it.');
  if (bytes > ILLUSTRATION_MAX_BYTES) issues.push(`The SVG is ${Math.round(bytes / 1024)} KB; the limit is 40 KB. Use fewer and simpler shapes.`);

  // Struktur: tag diizinkan, seimbang, tepat satu akar <svg>.
  const stack: string[] = [];
  let nodes = 0;
  let roots = 0;
  const forbidden = new Set<string>();
  for (const m of svg.matchAll(TAG)) {
    const [, close, rawName, , self] = m;
    const name = rawName!.toLowerCase();
    if (!ALLOWED_TAGS.has(name)) forbidden.add(name);
    if (close === '/') {
      if (stack.pop() !== name) issues.push(`Unbalanced tags near </${rawName}>. Every element must be closed in order.`);
      continue;
    }
    nodes += 1;
    if (name === 'svg' && stack.length === 0) roots += 1;
    if (self !== '/') stack.push(name);
  }
  if (stack.length > 0) issues.push(`Unclosed element(s): ${stack.slice(-3).join(', ')}.`);
  if (forbidden.size > 0) issues.push(`Disallowed element(s): ${[...forbidden].join(', ')}. Use only shapes, gradients, clipPath, and mask (no text or images).`);
  if (roots !== 1) issues.push(`Expected exactly one root <svg> element, found ${roots}.`);
  if (nodes > ILLUSTRATION_MAX_NODES) issues.push(`The SVG has ${nodes} elements; the limit is ${ILLUSTRATION_MAX_NODES}. Merge shapes.`);

  // viewBox: harus sah dan sama dengan yang diumumkan.
  const declared = parseViewBox(output.viewBox);
  if (!declared) issues.push(`The viewBox "${output.viewBox}" is invalid; use four numbers like "0 0 400 500".`);
  const rootTag = /<svg\b([^<>]*)>/i.exec(svg);
  const rootViewBox = rootTag ? /\sviewBox\s*=\s*"([^"]*)"/.exec(rootTag[1]!)?.[1] : undefined;
  if (rootTag && declared && rootViewBox === undefined) {
    svg = svg.replace(/<svg\b/i, `<svg viewBox="${declared.join(' ')}"`);
  } else if (rootViewBox !== undefined && declared) {
    const actual = parseViewBox(rootViewBox);
    if (!actual) issues.push('The root <svg> viewBox attribute is invalid.');
    else if (actual.some((n, i) => Math.abs(n - declared[i]!) > 1e-6)) issues.push('The "viewBox" field must equal the viewBox attribute of the root <svg>.');
  }
  if (declared && options.aspect !== undefined) {
    const ratio = declared[2] / declared[3];
    if (Math.abs(ratio - options.aspect) / options.aspect > 0.35) warnings.push(`The drawing is ${ratio.toFixed(2)}:1 but the element box is about ${options.aspect.toFixed(2)}:1; it will be letterboxed.`);
  }

  // Bagian bernama + pivot.
  const present = new Map<string, { hasPivot: boolean }>();
  for (const m of svg.matchAll(TAG)) {
    if (m[1] === '/') continue;
    const attrs = m[3] ?? '';
    const id = /\sid="([^"]*)"/.exec(attrs)?.[1];
    if (id && /^part-[a-z0-9-]+$/.test(id)) present.set(id, { hasPivot: /\sdata-pivot="/.test(attrs) });
  }
  const missing = options.requiredParts.filter((p) => !present.has(p));
  if (missing.length > 0) issues.push(`Missing required part(s): ${missing.join(', ')}. Wrap each in <g id="part-…" data-pivot="x,y">, spelled exactly.`);
  const declaredParts = output.parts.filter((p) => present.has(p.id));
  for (const p of output.parts) if (!present.has(p.id)) warnings.push(`Part "${p.id}" is listed but not found in the SVG.`);
  svg = svg.replace(TAG, (full, close: string, name: string, attrs: string, self: string) => {
    if (close === '/') return full;
    const id = /\sid="([^"]*)"/.exec(attrs)?.[1];
    const part = id ? declaredParts.find((p) => p.id === id) : undefined;
    if (!part || present.get(part.id)?.hasPivot) return full;
    return `<${name}${attrs} data-pivot="${part.pivot[0]},${part.pivot[1]}"${self}>`;
  });

  // Palet: hanya var(--p-token) dari tema; warna literal dibatasi.
  const known = new Set(options.paletteTokens.map((t) => t.toLowerCase()));
  const paints: string[] = [];
  for (const m of svg.matchAll(PAINT_ATTR)) paints.push((m[3] ?? m[4] ?? '').trim());
  for (const m of svg.matchAll(PAINT_STYLE)) paints.push(m[2]!.trim());
  const literal = paints.filter((p) => !SAFE_PAINT.test(p));
  const unknownTokens = new Set<string>();
  for (const p of paints) for (const t of p.matchAll(VAR_TOKEN)) if (!known.has(t[1]!.toLowerCase())) unknownTokens.add(t[1]!);
  if (unknownTokens.size > 0) issues.push(`Unknown palette variable(s): ${[...unknownTokens].map((t) => `--p-${t}`).join(', ')}. Use only: ${options.paletteTokens.map((t) => `var(--p-${t})`).join(', ')}.`);
  if (paints.length > 0 && literal.length / paints.length > MAX_LITERAL_PAINT_SHARE) {
    issues.push(`${literal.length} of ${paints.length} colors are hard-coded (e.g. ${literal[0]}). Use var(--p-<token>) from the palette instead.`);
  } else if (literal.length > 0) {
    warnings.push(`${literal.length} hard-coded color(s) will not follow the theme palette.`);
  }

  if (issues.length > 0 || !declared) return { ok: false, issues };
  return {
    ok: true,
    value: {
      svg,
      viewBox: declared,
      parts: declaredParts.map((p) => ({ id: p.id, pivot: [p.pivot[0], p.pivot[1]], description: p.description })),
      nodes,
      bytes: new TextEncoder().encode(svg).length,
      warnings,
    },
  };
}

// ---------- cache ----------
export interface IllustrationRecord {
  svg: string;
  viewBox: [number, number, number, number];
  parts: { id: string; pivot: [number, number]; description: string }[];
  /** Model yang menggambar (untuk asal-usul di Pustaka Saya, T-153). */
  model: string;
  /** Deskripsi permintaan asli; dipakai Pustaka Saya agar prop yang disimpan bisa dicari. Tidak ada di cache lama. */
  description?: string;
}

export interface IllustrationCache {
  get(key: string): Promise<IllustrationRecord | undefined>;
  set(key: string, value: IllustrationRecord): Promise<void>;
}

export function createMemoryIllustrationCache(): IllustrationCache & { size(): number } {
  const map = new Map<string, IllustrationRecord>();
  return {
    get: async (key) => map.get(key),
    set: async (key, value) => void map.set(key, value),
    size: () => map.size,
  };
}

export interface IllustrateInput extends IllustratePromptInput {
  mode?: QualityMode;
  model?: string;
  /** "Kualitas ilustrasi maksimum" (docs/04): memakai model terkuat (Opus) untuk menggambar. */
  maxQuality?: boolean;
}

const squash = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Kunci cache: hash (tema + gaya + deskripsi + bagian + bentuk + model). Deskripsi dinormalisasi (huruf kecil, spasi
 * rapat) dan bagian diurutkan, sehingga permintaan yang sama secara makna tidak digambar dua kali.
 */
export function illustrationKey(input: IllustrateInput): string {
  const model = illustrateModel(input);
  const basis = JSON.stringify({
    v: ILLUSTRATE_VERSION,
    theme: input.theme.id,
    palette: Object.keys(input.theme.palette).sort(),
    style: squash(input.styleGuide),
    description: squash(input.description),
    parts: [...input.parts].sort(),
    aspect: input.aspect === undefined ? null : Math.round(input.aspect * 10) / 10,
    model,
  });
  return createHash('sha256').update(basis).digest('hex').slice(0, 24);
}

export function illustrateModel(input: Pick<IllustrateInput, 'mode' | 'model' | 'maxQuality'>): string {
  if (input.model) return input.model;
  const models = claudeModelsFor(input.maxQuality ? 'max' : (input.mode ?? 'balanced'));
  return models.scene;
}

/** Permintaan terstruktur satu percobaan (dipakai juga oleh pembuat fixture). */
export function illustrateRequest(input: IllustrateInput): StructuredRequest<IllustrationOutputData> {
  const prompt = buildIllustratePrompt(input);
  return {
    model: illustrateModel(input),
    system: prompt.system,
    messages: prompt.messages,
    maxTokens: ILLUSTRATE_MAX_TOKENS,
    effort: 'medium',
    schema: IllustrationOutput,
    schemaName: 'IllustrationOutput',
  };
}

// ---------- stage ----------
export type IllustrateResult =
  | { status: 'ok'; illustration: IllustrationRecord; cached: boolean; attempts: number; warnings: string[]; usage: Usage; key: string }
  | {
      /** Gagal digambar → prop pustaka terdekat; peringatan dikirim ke pengguna. */
      status: 'fallback';
      libraryId: string;
      warning: string;
      issues: string[];
      attempts: number;
      usage: Usage;
      key: string;
    }
  | { status: 'failed'; issues: string[]; error?: AIError; attempts: number; usage: Usage; key: string }
  | { status: 'cancelled'; usage: Usage; key: string };

export interface IllustrateOptions {
  cache?: IllustrationCache;
  signal?: AbortSignal;
  /** Pustaka tema untuk fallback "prop terdekat" (pencarian semantik atas deskripsi). */
  library?: LibraryIndex;
  /**
   * Pemeriksaan visual opsional (render thumbnail 256 px + CRITIC ringan, T-152): mengembalikan alasan bila gambar
   * tidak mirip/sesuai gaya. Kegagalan memakai jatah gambar ulang yang sama.
   */
  check?: (illustration: IllustrationRecord) => Promise<string | undefined>;
}

const ZERO: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const add = (a: Usage, b: Usage): Usage => ({ input: a.input + b.input, output: a.output + b.output, cacheRead: (a.cacheRead ?? 0) + (b.cacheRead ?? 0), cacheWrite: (a.cacheWrite ?? 0) + (b.cacheWrite ?? 0) });

function fallbackFor(input: IllustrateInput, options: IllustrateOptions): string | undefined {
  const hits = options.library?.search(input.description, { kinds: ['prop'], themeId: input.theme.id, limit: 10 }) ?? [];
  const wanted = input.parts.map((p) => p.replace(/^part-/, ''));
  // Utamakan prop yang punya bagian yang diminta, selain itu yang paling mirip.
  const withParts = hits.find((h) => wanted.every((w) => h.item.parts?.some((p) => p.id === w || p.id === `part-${w}`)));
  return (withParts ?? hits[0])?.item.id;
}

/**
 * Stage 3a — ILLUSTRATE. Cache dulu (permintaan identik tidak memanggil API); selain itu menggambar, memvalidasi, dan
 * bila perlu menggambar ulang SEKALI dengan daftar masalahnya. Tetap gagal → prop pustaka terdekat + peringatan;
 * tanpa kandidat pustaka → `failed`. Error penyedia tidak dicoba ulang di sini (adapter sudah punya retry jaringan).
 */
export async function illustrate(provider: LLMProvider, input: IllustrateInput, options: IllustrateOptions = {}): Promise<IllustrateResult> {
  assertAnimateContextTokens(provider.capabilities);
  const key = illustrationKey(input);
  const cached = await options.cache?.get(key);
  if (cached) return { status: 'ok', illustration: cached, cached: true, attempts: 0, warnings: [], usage: { ...ZERO }, key };

  let usage: Usage = { ...ZERO };
  let issues: string[] = [];
  let attempts = 0;
  const model = input.model ?? defaultModelsFor(provider.id, input.maxQuality ? 'max' : (input.mode ?? 'balanced')).scene;

  while (attempts < ILLUSTRATE_MAX_ATTEMPTS) {
    if (options.signal?.aborted) return { status: 'cancelled', usage, key };
    attempts += 1;
    let result;
    try {
      result = await provider.structured(illustrateRequest({ ...input, model, issues }), options.signal);
    } catch (error) {
      if (options.signal?.aborted || (error instanceof AIError && error.code === 'CANCELLED')) return { status: 'cancelled', usage, key };
      const err = error instanceof AIError ? error : new AIError('UNKNOWN', error instanceof Error ? error.message : String(error));
      return fallbackOrFail(input, options, key, attempts, usage, [`Provider error: ${err.code}`], err);
    }
    usage = add(usage, result.usage);

    if (result.stopReason === 'max_tokens') {
      issues = ['The answer was cut off before the JSON ended. Draw a simpler prop with fewer shapes.'];
      continue;
    }
    const parsed = IllustrationOutput.safeParse(result.data);
    if (!parsed.success) {
      issues = [`The JSON did not match the schema: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ')}`];
      continue;
    }
    const checked = validateIllustration(parsed.data, { requiredParts: input.parts, paletteTokens: Object.keys(input.theme.palette), aspect: input.aspect });
    if (!checked.ok) {
      issues = checked.issues;
      continue;
    }
    const record: IllustrationRecord = { svg: checked.value.svg, viewBox: checked.value.viewBox, parts: checked.value.parts, model, description: input.description };
    const visual = await options.check?.(record);
    if (visual) {
      issues = [visual];
      continue;
    }
    await options.cache?.set(key, record);
    return { status: 'ok', illustration: record, cached: false, attempts, warnings: checked.value.warnings, usage, key };
  }
  return fallbackOrFail(input, options, key, attempts, usage, issues);
}

function fallbackOrFail(input: IllustrateInput, options: IllustrateOptions, key: string, attempts: number, usage: Usage, issues: string[], error?: AIError): IllustrateResult {
  const libraryId = fallbackFor(input, options);
  if (libraryId) {
    return { status: 'fallback', libraryId, warning: `Ilustrasi "${input.description.slice(0, 60)}" gagal dibuat; memakai prop pustaka terdekat (${libraryId}).`, issues, attempts, usage, key };
  }
  return { status: 'failed', issues, ...(error ? { error } : {}), attempts, usage, key };
}

export interface IllustrateBatchItem {
  /** Penanda milik pemanggil (mis. id elemen). */
  ref: string;
  input: IllustrateInput;
}

/**
 * Banyak permintaan paralel (maks. 3, docs/04). Permintaan identik yang berjalan bersamaan digabung menjadi satu
 * panggilan (cache baru terisi setelah selesai, jadi tanpa ini dua adegan yang meminta prop sama menggambar dua kali).
 */
export async function illustrateAll(provider: LLMProvider, items: readonly IllustrateBatchItem[], options: IllustrateOptions & { concurrency?: number } = {}): Promise<Map<string, IllustrateResult>> {
  const concurrency = Math.min(3, Math.max(1, Math.floor(options.concurrency ?? 3)));
  const inflight = new Map<string, Promise<IllustrateResult>>();
  const results = new Map<string, IllustrateResult>();
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const item = items[cursor++]!;
      const key = illustrationKey(item.input);
      let pending = inflight.get(key);
      const owner = pending === undefined;
      if (!pending) {
        pending = illustrate(provider, item.input, options);
        inflight.set(key, pending);
      }
      const r = await pending;
      // Hanya pemilik panggilan yang menanggung biaya; duplikat memakai hasil yang sama tanpa biaya.
      if (owner) results.set(item.ref, r);
      else results.set(item.ref, r.status === 'ok' ? { ...r, cached: true, attempts: 0, usage: { ...ZERO } } : { ...r, usage: { ...ZERO } });
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}
