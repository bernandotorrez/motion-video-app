import { AIError } from './errors';
import { parseRetryAfter } from './retry';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Daftar nama header tambahan yang boleh dikirim ke penyedia kustom (docs/04 §1.4). */
export const PROVIDER_EXTRA_HEADERS = ['HTTP-Referer', 'X-Title'] as const;
const ALLOWED_EXTRA_HEADER_SET = new Set(PROVIDER_EXTRA_HEADERS.map((h) => h.toLowerCase()));

/** `https://` untuk semua host; `http://` hanya untuk host lokal. Skema/kredensial di URL ditolak. */
export function isAllowedProviderBaseUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  if (url.protocol === 'https:') return true;
  return url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname);
}

/** Menyaring header kustom sesuai allowlist dan memangkas karakter newline agar aman. */
export function sanitizeExtraHeaders(extra: Record<string, string> | undefined): Record<string, string> {
  if (!extra) return {};
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(extra)) {
    if (!ALLOWED_EXTRA_HEADER_SET.has(k.toLowerCase())) continue;
    clean[k] = v.replace(/[\r\n]/g, '').slice(0, 200);
  }
  return clean;
}

/**
 * Redirect tidak boleh diikuti: API key tidak boleh pernah sampai ke host lain (docs/04 §1.4).
 * Respons 3xx diserahkan ke pemanggil sebagai 3xx (yang dipetakan ke `BAD_REQUEST`).
 */
export function noRedirectFetch(base: typeof fetch): typeof fetch {
  return async (input, init) => {
    const res = await base(input, { ...init, redirect: 'manual' });
    if (res.status >= 300 && res.status < 400) {
      throw mapHttpStatusError(res.status, 'Pengalihan (redirect) ke host lain ditolak', res.headers);
    }
    return res;
  };
}

const SPEND_CAP = /spend|usage limit|billing|credit|quota/i;

function asHeaderGetter(headers: Headers | Record<string, string> | undefined): { get(name: string): string | null } | undefined {
  if (!headers) return undefined;
  if (typeof (headers as Headers).get === 'function') return headers as Headers;
  const record = headers as Record<string, string>;
  return {
    get: (name: string) => {
      const target = name.toLowerCase();
      for (const [k, v] of Object.entries(record)) {
        if (k.toLowerCase() === target) return v;
      }
      return null;
    },
  };
}

/** Pemetaan status HTTP umum (401/402/429/5xx/3xx/4xx) menjadi `AIError`. */
export function mapHttpStatusError(
  status: number,
  message: string,
  headers?: Headers | Record<string, string>,
  requestId?: string,
): AIError {
  const retryAfterMs = parseRetryAfter(asHeaderGetter(headers));
  const withId = (msg: string) => (requestId ? `${msg} (${requestId})` : msg);
  const base = { status, ...(retryAfterMs !== undefined ? { retryAfterMs } : {}) };
  if (status >= 300 && status < 400) return new AIError('BAD_REQUEST', 'Pengalihan (redirect) ke host lain ditolak', base);
  if (status === 401 || status === 403) return new AIError('AUTH_INVALID', withId('Key ditolak penyedia'), base);
  if (status === 402) return new AIError('QUOTA_EXCEEDED', withId('Masalah penagihan/kredit di akun penyedia'), base);
  if (status === 429) {
    return SPEND_CAP.test(message)
      ? new AIError('QUOTA_EXCEEDED', withId('Batas pengeluaran akun tercapai'), base)
      : new AIError('RATE_LIMITED', withId('Terlalu banyak permintaan'), { ...base, retryable: true });
  }
  if (status >= 500) return new AIError('PROVIDER_UNAVAILABLE', withId(`Penyedia bermasalah (${status})`), { ...base, retryable: true });
  return new AIError('BAD_REQUEST', withId(`Permintaan ditolak: ${message.slice(0, 300)}`), base);
}

export function mapNetworkError(e: unknown): AIError {
  if (e instanceof AIError) return e;
  if (e instanceof Error) {
    if (e.name === 'AbortError') return new AIError('CANCELLED', 'Dibatalkan');
    if (e.name === 'TimeoutError') return new AIError('PROVIDER_UNAVAILABLE', 'Waktu tunggu habis', { retryable: true });
    if (/network|fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|socket/i.test(e.message)) {
      return new AIError('NETWORK_OFFLINE', 'Tidak dapat terhubung ke penyedia AI', { retryable: true });
    }
  }
  return new AIError('UNKNOWN', e instanceof Error ? e.name : 'Kesalahan tak dikenal');
}

/** Parsing JSON ketat untuk `json_schema`, atau longgar (melepas blok pagar kode markdown) untuk `json_object`/`prompt_only`. */
export function parseStructuredText(rawText: string, mode: 'json_schema' | 'json_object' | 'prompt_only'): unknown {
  try {
    return JSON.parse(rawText);
  } catch {
    if (mode === 'json_schema') return undefined;
  }
  const trimmed = rawText.trim();
  const fenced = /^```(?:json)?\s*\n?([\s\S]*?)\n?```\s*$/i.exec(trimmed);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1]);
    } catch {
      // lanjut ke ekstraksi objek terluar
    }
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/** Generator baris event SSE `data: ...` dari body teks/stream. */
export async function* iterSseData(body: ReadableStream<Uint8Array>): AsyncIterable<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        yield payload;
      }
    }
    const tail = buffer.trim();
    if (tail.startsWith('data:')) {
      const payload = tail.slice(5).trim();
      if (payload && payload !== '[DONE]') yield payload;
    }
  } finally {
    reader.releaseLock();
  }
}
