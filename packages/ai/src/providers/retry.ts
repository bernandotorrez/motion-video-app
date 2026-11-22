import { AIError } from './errors';

export interface RetryOptions {
  /** Jumlah percobaan total (termasuk yang pertama). */
  maxAttempts?: number;
  baseDelayMs?: number;
  /** Batas jeda yang mau ditunggu; saran penyedia di atas ini → gagal cepat agar UI bisa menawarkan "coba lagi nanti". */
  maxDelayMs?: number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
  signal?: AbortSignal | undefined;
  onRetry?: (info: { attempt: number; delayMs: number; error: AIError }) => void;
}

export const defaultSleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new AIError('CANCELLED', 'Dibatalkan'));
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new AIError('CANCELLED', 'Dibatalkan'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

/**
 * Menjalankan `fn` dengan percobaan ulang untuk error `retryable`. Jeda = `retry-after` penyedia bila ada, selain itu
 * backoff eksponensial dengan jitter penuh-setengah (0,5–1,0 × base·2^n).
 */
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 4;
  const base = options.baseDelayMs ?? 1000;
  const maxDelay = options.maxDelayMs ?? 60_000;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (e) {
      if (!(e instanceof AIError) || !e.retryable || attempt >= maxAttempts) throw e;
      if (options.signal?.aborted) throw new AIError('CANCELLED', 'Dibatalkan');
      const suggested = e.retryAfterMs;
      if (suggested !== undefined && suggested > maxDelay) throw e; // terlalu lama menunggu: serahkan ke pemanggil
      const delayMs = suggested ?? Math.min(maxDelay, Math.round(base * 2 ** (attempt - 1) * (0.5 + random() * 0.5)));
      options.onRetry?.({ attempt, delayMs, error: e });
      await sleep(delayMs, options.signal);
    }
  }
}

/** `retry-after-ms` (ms), `retry-after` (detik atau tanggal HTTP) → ms; `undefined` bila tak ada/tak valid. */
export function parseRetryAfter(headers: { get(name: string): string | null } | undefined, now: () => number = Date.now): number | undefined {
  if (!headers) return undefined;
  const ms = headers.get('retry-after-ms');
  if (ms !== null && ms.trim() !== '' && Number.isFinite(Number(ms)) && Number(ms) >= 0) return Math.round(Number(ms));
  const raw = headers.get('retry-after');
  if (raw === null || raw.trim() === '') return undefined;
  const secs = Number(raw);
  if (Number.isFinite(secs)) return secs >= 0 ? Math.round(secs * 1000) : undefined;
  const date = Date.parse(raw);
  return Number.isNaN(date) ? undefined : Math.max(0, date - now());
}
