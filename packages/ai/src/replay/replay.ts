import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { AIError } from '../providers/errors';

/**
 * Rekam/putar ulang respons AI di tingkat `fetch` (docs/04 §Test, T-041). Karena di tingkat HTTP, semua adapter
 * (Anthropic, Google, kustom) dan jalur streaming SSE ikut tercakup tanpa kode khusus.
 *
 * - `AI_RECORD=1`  : panggil API sungguhan, simpan respons ke fixture.
 * - `AI_REPLAY=1`  : TIDAK PERNAH memanggil jaringan; hanya memutar fixture (hilang → error yang menjelaskan cara merekam).
 * - Fixture tidak menyimpan header permintaan (key) dan menolak ditulis bila isinya mirip key.
 */
export type AIMode = 'live' | 'record' | 'replay';

/** Subkelas `AIError` (tidak pernah di-retry) agar adapter meneruskannya apa adanya, bukan menyamarkannya sebagai error jaringan. */
export class ReplayError extends AIError {
  constructor(message: string, readonly replayCode: 'MISSING_FIXTURE' | 'SECRET_IN_FIXTURE' | 'BAD_FIXTURE' | 'CONFLICTING_MODES') {
    super('UNKNOWN', message, { retryable: false });
    this.name = 'ReplayError';
  }
}

const truthy = (v: string | undefined) => v === '1' || v === 'true';

export function resolveAIMode(env: Record<string, string | undefined>): AIMode {
  const record = truthy(env['AI_RECORD']);
  const replay = truthy(env['AI_REPLAY']);
  if (record && replay) throw new ReplayError('AI_RECORD dan AI_REPLAY tidak boleh aktif bersamaan', 'CONFLICTING_MODES');
  return record ? 'record' : replay ? 'replay' : 'live';
}

/** JSON dengan kunci terurut: dua objek yang sama secara semantik selalu menghasilkan teks yang sama. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v === undefined ? null : v)).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

/** Path + query dengan parameter terurut (host sengaja diabaikan: proxy/baseURL berbeda memakai fixture yang sama). */
export function normalizeUrl(url: string): string {
  const u = new URL(url);
  const params = [...u.searchParams.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const query = params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  return `${u.pathname}${query ? `?${query}` : ''}`;
}

export function requestHash(method: string, url: string, body: unknown, variant = 'default'): string {
  const basis = stableStringify({ method: method.toUpperCase(), url: normalizeUrl(url), body: body ?? null, variant });
  return createHash('sha256').update(basis).digest('hex').slice(0, 24);
}

/**
 * Varian dari key uji: `replay-<varian>-…` memilih fixture berbeda untuk permintaan yang identik
 * (mis. `replay-invalid-123` → respons 401). Key sungguhan dan `replay-valid-…` = varian `default`.
 */
export function variantFromHeaders(headers: Headers): string {
  const candidates = [
    headers.get('authorization'),
    headers.get('x-goog-api-key'),
    headers.get('x-api-key'),
    headers.get('xi-api-key'),
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const stripped = raw.replace(/^Bearer\s+/i, '');
    const m = /^replay-([a-z0-9]+)-/i.exec(stripped);
    if (m) {
      const variant = m[1]!.toLowerCase();
      return variant === 'valid' ? 'default' : variant;
    }
  }
  return 'default';
}

export function variantFromAuthorization(authorization: string | null): string {
  const h = new Headers();
  if (authorization) h.set('authorization', authorization);
  return variantFromHeaders(h);
}

export interface Fixture {
  version: 1;
  recordedAt: string;
  /** true = ditulis tangan/sintetis, bukan rekaman API sungguhan. */
  synthetic?: boolean;
  provider: string;
  stage: string;
  variant: string;
  request: { method: string; path: string; body: unknown };
  response: { status: number; headers: Record<string, string>; body: string };
}

/** Header respons yang aman dan berguna untuk diputar ulang. */
const KEEP_HEADERS = ['content-type', 'retry-after', 'retry-after-ms', 'request-id'];

const SECRET = /sk-ant-[A-Za-z0-9_-]{4,}|sk-or-[A-Za-z0-9_-]{4,}|\bsk-[A-Za-z0-9_-]{16,}|\bAIza[0-9A-Za-z_-]{20,}|\b(x-goog-api-key|x-api-key|xi-api-key):\s*[A-Za-z0-9._~+/=-]{8,}|\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/i;

export interface AIFetchOptions {
  mode: AIMode;
  /** Folder fixture, mis. `tests/fixtures/ai`. */
  dir: string;
  /** `fetch` asli (live/record). */
  baseFetch?: typeof fetch;
  /** Nama penyedia untuk subfolder (default dari host: api.anthropic.com → anthropic). */
  provider?: string;
  /** Tahap pipeline (plan/animate/…): subfolder, memudahkan meninjau. */
  stage?: string;
  /** Tandai fixture sebagai sintetis (ditulis tangan/dihasilkan skrip, bukan rekaman API sungguhan). */
  synthetic?: boolean;
  now?: () => Date;
}

const providerFromHost = (url: string): string => {
  const host = new URL(url).hostname;
  if (host.includes('anthropic')) return 'anthropic';
  if (host.includes('googleapis') || host.includes('google')) return 'google';
  return host.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
};

const fixturePath = (o: AIFetchOptions, provider: string, hash: string, variant: string) =>
  join(o.dir, provider, o.stage ?? '_', variant === 'default' ? '' : variant, `${hash}.json`);

async function readBody(init: RequestInit | undefined): Promise<unknown> {
  const raw = init?.body;
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'string') throw new ReplayError('Hanya body JSON (string) yang bisa direkam', 'BAD_FIXTURE');
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/** Mengubah teks respons menjadi aliran per-peristiwa SSE (deterministik, tanpa jeda) agar UI bertahap tetap teruji. */
function sseStream(text: string): ReadableStream<Uint8Array> {
  const parts = text.split(/(?<=\n\n)/);
  const enc = new TextEncoder();
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i >= parts.length) return controller.close();
      controller.enqueue(enc.encode(parts[i++]));
    },
  });
}

export function createAIFetch(options: AIFetchOptions): typeof fetch {
  const now = options.now ?? (() => new Date());

  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const provider = options.provider ?? providerFromHost(url);
    const headers = new Headers(init?.headers);
    const variant = variantFromHeaders(headers);
    const body = await readBody(init);
    const hash = requestHash(method, url, body, variant);
    const path = fixturePath(options, provider, hash, variant);

    if (options.mode === 'live') return (options.baseFetch ?? fetch)(input, init);

    if (options.mode === 'replay') {
      let fixture: Fixture;
      try {
        fixture = JSON.parse(await readFile(path, 'utf8')) as Fixture;
      } catch (e) {
        if ((e as { code?: string }).code === 'ENOENT') {
          throw new ReplayError(
            `Fixture AI tidak ditemukan (${provider}/${options.stage ?? '_'}/${variant}/${hash}). Prompt/model berubah? Rekam ulang dengan AI_RECORD=1.`,
            'MISSING_FIXTURE',
          );
        }
        throw new ReplayError(`Fixture AI rusak: ${path}`, 'BAD_FIXTURE');
      }
      if (fixture.version !== 1 || typeof fixture.response?.status !== 'number') throw new ReplayError(`Fixture AI tidak dikenali: ${path}`, 'BAD_FIXTURE');
      const isSse = (fixture.response.headers['content-type'] ?? '').includes('text/event-stream');
      const status = fixture.response.status;
      const noBody = status === 204 || status === 304 || (status >= 300 && status < 400);
      return new Response(noBody ? null : isSse ? sseStream(fixture.response.body) : fixture.response.body, { status, headers: fixture.response.headers });
    }

    // record
    const response = await (options.baseFetch ?? fetch)(input, init);
    const text = await response.clone().text();
    const kept: Record<string, string> = {};
    for (const name of KEEP_HEADERS) {
      const v = response.headers.get(name);
      if (v !== null) kept[name] = v;
    }
    const fixture: Fixture = {
      version: 1,
      recordedAt: now().toISOString(),
      ...(options.synthetic ? { synthetic: true } : {}),
      provider,
      stage: options.stage ?? '_',
      variant,
      request: { method, path: normalizeUrl(url), body: body ?? null },
      response: { status: response.status, headers: kept, body: text },
    };
    const serialized = `${JSON.stringify(fixture, null, 2)}\n`;
    if (SECRET.test(serialized)) throw new ReplayError('Fixture ditolak: isinya mirip API key. Periksa prompt/respons sebelum merekam.', 'SECRET_IN_FIXTURE');
    await mkdir(dirname(path), { recursive: true });
    const tmp = `${path}.tmp`;
    await writeFile(tmp, serialized);
    await rename(tmp, path);
    return response;
  };
}
