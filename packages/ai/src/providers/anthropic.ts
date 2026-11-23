import Anthropic from '@anthropic-ai/sdk';
import { toLLMJsonSchema } from '@gerak/scene-spec';
import { AIError } from './errors';
import { isAllowedProviderBaseUrl, noRedirectFetch, parseStructuredText, sanitizeExtraHeaders } from './http';
import { parseRetryAfter, withRetry, type RetryOptions } from './retry';
import type {
  ChatRequest,
  ContentPart,
  LLMProvider,
  Message,
  ModelInfo,
  ProviderCapabilities,
  StopReason,
  StreamChunk,
  StructuredRequest,
  StructuredResult,
  SystemBlock,
  TestResult,
  Usage,
} from './types';

export interface AnthropicProviderOptions {
  apiKey: string;
  /** Default endpoint resmi; proxy/gateway berformat Anthropic memakai adapter yang sama. */
  baseURL?: string;
  /** Header tambahan tervalidasi allowlist (HTTP-Referer, X-Title). */
  extraHeaders?: Record<string, string>;
  /** Disuntik untuk tes (mock HTTP). */
  fetch?: typeof fetch;
  timeoutMs?: number;
  retry?: Pick<RetryOptions, 'maxAttempts' | 'baseDelayMs' | 'maxDelayMs' | 'sleep' | 'random' | 'onRetry'>;
}

const CAPABILITIES: ProviderCapabilities = {
  streaming: true,
  structured: 'json_schema',
  vision: true,
  webSearch: true,
  promptCaching: true,
};

/** Pesan 429 yang sebenarnya batas pengeluaran/kredit: menunggu tidak membantu. */
const SPEND_CAP = /spend|usage limit|billing|credit|quota/i;

/**
 * Anthropic menolak `output_config.format` dengan 400 bila skema melampaui batas grammar compiler
 * (mis. > 24 parameter opsional pada `LLMScene`) atau memakai fitur JSON Schema yang tak didukung.
 */
const SCHEMA_UNSUPPORTED =
  /output_config|json_schema|too complex|compiled grammar|grammar.*(?:too )?large|optional parameters|oneOf|prefixItems|(?:schema|format).*(?:complex|large|unsupported|not supported|invalid)|(?:unsupported|not supported|invalid).*schema/i;

const isSchemaRejection = (e: unknown): boolean =>
  e instanceof AIError && e.code === 'BAD_REQUEST' && SCHEMA_UNSUPPORTED.test(e.message);

export function mapAnthropicError(e: unknown): AIError {
  if (e instanceof AIError) return e;
  if (e instanceof Anthropic.APIUserAbortError) return new AIError('CANCELLED', 'Dibatalkan');
  // SDK membungkus error dari `fetch` kita sebagai APIConnectionError; AIError (mis. ReplayError) harus tetap utuh.
  if (e instanceof Anthropic.APIError && e.cause instanceof AIError) return e.cause;
  if (e instanceof Anthropic.APIConnectionTimeoutError) return new AIError('PROVIDER_UNAVAILABLE', 'Waktu tunggu habis', { retryable: true });
  if (e instanceof Anthropic.APIConnectionError) return new AIError('NETWORK_OFFLINE', 'Tidak dapat terhubung ke penyedia AI', { retryable: true });
  if (e instanceof Anthropic.APIError) {
    const status = e.status ?? 0;
    const retryAfterMs = parseRetryAfter(e.headers);
    const withId = (msg: string) => (e.requestID ? `${msg} (${e.requestID})` : msg);
    const base = { status, ...(retryAfterMs !== undefined ? { retryAfterMs } : {}) };
    if (status === 401 || status === 403) return new AIError('AUTH_INVALID', withId('Key ditolak penyedia'), base);
    if (status === 402) return new AIError('QUOTA_EXCEEDED', withId('Masalah penagihan/kredit di akun penyedia'), base);
    if (status === 429) {
      return SPEND_CAP.test(e.message)
        ? new AIError('QUOTA_EXCEEDED', withId('Batas pengeluaran akun tercapai'), base)
        : new AIError('RATE_LIMITED', withId('Terlalu banyak permintaan'), { ...base, retryable: true });
    }
    if (status >= 500) return new AIError('PROVIDER_UNAVAILABLE', withId(`Penyedia bermasalah (${status})`), { ...base, retryable: true });
    if (status >= 300 && status < 400) return new AIError('BAD_REQUEST', 'Pengalihan (redirect) ke host lain ditolak', base);
    return new AIError('BAD_REQUEST', withId(`Permintaan ditolak: ${e.message.slice(0, 300)}`), base);
  }
  return new AIError('UNKNOWN', e instanceof Error ? e.name : 'Kesalahan tak dikenal');
}

const toUsage = (u: Anthropic.Usage): Usage => ({
  input: u.input_tokens,
  output: u.output_tokens,
  ...(u.cache_read_input_tokens ? { cacheRead: u.cache_read_input_tokens } : {}),
  ...(u.cache_creation_input_tokens ? { cacheWrite: u.cache_creation_input_tokens } : {}),
});

const toSystem = (blocks: SystemBlock[] | undefined): Anthropic.TextBlockParam[] | undefined =>
  blocks?.map((b) => ({ type: 'text' as const, text: b.text, ...(b.cacheable ? { cache_control: { type: 'ephemeral' as const } } : {}) }));

const toPart = (p: ContentPart): Anthropic.ContentBlockParam =>
  p.type === 'text'
    ? { type: 'text', text: p.text }
    : { type: 'image', source: { type: 'base64', media_type: p.mediaType, data: p.dataBase64 } };

const toMessages = (messages: Message[]): Anthropic.MessageParam[] =>
  messages.map((m) => ({ role: m.role, content: typeof m.content === 'string' ? m.content : m.content.map(toPart) }));

/**
 * Adapter Claude (docs/04 §1.1). Sengaja TIDAK mengirim `temperature`/`top_p`/`top_k`/`thinking`/`budget_tokens`
 * (ditolak 400 di model terbaru; thinking adaptif adalah default, kedalaman lewat `output_config.effort`) dan tidak
 * memakai forced `tool_choice` (ditolak Sonnet/Opus 5.5): keluaran terstruktur lewat `output_config.format`.
 */
export class AnthropicProvider implements LLMProvider {
  readonly id = 'anthropic' as const;
  readonly capabilities = CAPABILITIES;
  private readonly client: Anthropic;
  private readonly retry: AnthropicProviderOptions['retry'];
  /** Nama skema yang pernah ditolak compiler grammar Anthropic; permintaan berikutnya langsung memakai mode prompt JSON. */
  private readonly unstrictSchemas = new Set<string>();

  constructor(options: AnthropicProviderOptions) {
    if (options.baseURL && !isAllowedProviderBaseUrl(options.baseURL)) {
      throw new AIError('BAD_REQUEST', 'baseUrl penyedia tidak aman atau tidak valid');
    }
    const defaultHeaders = sanitizeExtraHeaders(options.extraHeaders);
    this.retry = options.retry;
    this.client = new Anthropic({
      apiKey: options.apiKey,
      ...(options.baseURL ? { baseURL: options.baseURL } : {}),
      ...(Object.keys(defaultHeaders).length > 0 ? { defaultHeaders } : {}),
      fetch: noRedirectFetch(options.fetch ?? globalThis.fetch.bind(globalThis)),
      maxRetries: 0, // percobaan ulang dikendalikan `withRetry` (retry-after, jitter, batas, pembatalan)
      timeout: options.timeoutMs ?? 10 * 60_000,
    });
  }

  private run<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    return withRetry(
      async () => {
        try {
          return await fn();
        } catch (e) {
          throw mapAnthropicError(e);
        }
      },
      { ...this.retry, signal },
    );
  }

  private params(req: ChatRequest, format?: Record<string, unknown>): Anthropic.MessageCreateParamsStreaming {
    const system = toSystem(req.system);
    return {
      model: req.model,
      max_tokens: req.maxTokens,
      stream: true,
      ...(system ? { system } : {}),
      messages: toMessages(req.messages),
      ...(req.effort || format
        ? { output_config: { ...(req.effort ? { effort: req.effort } : {}), ...(format ? { format: { type: 'json_schema' as const, schema: format } } : {}) } }
        : {}),
    };
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    return this.run(async () => {
      const out: ModelInfo[] = [];
      for await (const m of this.client.models.list({ limit: 100 }, { signal })) {
        out.push({
          id: m.id,
          displayName: m.display_name,
          ...(typeof m.max_input_tokens === 'number' ? { contextTokens: m.max_input_tokens } : {}),
          ...(typeof m.max_tokens === 'number' ? { maxOutputTokens: m.max_tokens } : {}),
        });
      }
      return out;
    }, signal);
  }

  private unstrictChat<T>(req: StructuredRequest<T>): ChatRequest {
    const note: SystemBlock = {
      text: `PENTING: Kembalikan HANYA satu objek JSON valid yang sesuai skema ${req.schemaName} (tanpa teks pembuka/penutup atau pagar kode markdown).`,
    };
    return { ...req, system: [...(req.system ?? []), note] };
  }

  async structured<T>(req: StructuredRequest<T>, signal?: AbortSignal): Promise<StructuredResult> {
    let usedStrict = !this.unstrictSchemas.has(req.schemaName);
    const invoke = (strict: boolean) => {
      const p = strict
        ? this.params(req, toLLMJsonSchema(req.schema, 'anthropic') as Record<string, unknown>)
        : this.params(this.unstrictChat(req));
      return this.run(() => this.client.messages.stream(p, { signal }).finalMessage(), signal);
    };

    let message: Anthropic.Message;
    try {
      message = await invoke(usedStrict);
    } catch (e) {
      if (usedStrict && isSchemaRejection(e)) {
        this.unstrictSchemas.add(req.schemaName);
        usedStrict = false;
        message = await invoke(false);
      } else {
        throw e;
      }
    }

    // Penolakan harus dicek SEBELUM membaca isi (docs/04 §1.1).
    if (message.stop_reason === 'refusal') throw new AIError('REFUSAL', 'Model menolak permintaan ini');

    const rawText = message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    const data = parseStructuredText(rawText, usedStrict ? 'json_schema' : 'prompt_only');
    return { data, rawText, usage: toUsage(message.usage), stopReason: (message.stop_reason ?? 'end_turn') as StopReason };
  }

  stream(req: ChatRequest, signal?: AbortSignal): AsyncIterable<StreamChunk> {
    return this.streamFrom(() => this.params(req), undefined, undefined, signal);
  }

  streamStructured<T>(req: StructuredRequest<T>, signal?: AbortSignal): AsyncIterable<StreamChunk> {
    const useStrict = !this.unstrictSchemas.has(req.schemaName);
    const primary = () =>
      useStrict
        ? this.params(req, toLLMJsonSchema(req.schema, 'anthropic') as Record<string, unknown>)
        : this.params(this.unstrictChat(req));
    const fallback = useStrict ? () => this.params(this.unstrictChat(req)) : undefined;
    return this.streamFrom(primary, fallback, req.schemaName, signal);
  }

  private async *streamFrom(
    buildParams: () => Anthropic.MessageCreateParamsStreaming,
    fallbackParams: (() => Anthropic.MessageCreateParamsStreaming) | undefined,
    schemaName: string | undefined,
    signal?: AbortSignal,
  ): AsyncIterable<StreamChunk> {
    const startWith = (params: Anthropic.MessageCreateParamsStreaming) =>
      this.run(async () => {
        const stream = this.client.messages.stream(params, { signal });
        const iterator = stream[Symbol.asyncIterator]();
        return { stream, iterator, first: await iterator.next() };
      }, signal);

    // Percobaan ulang hanya sampai peristiwa pertama; bila grammar ditolak, degradasi ke mode prompt JSON.
    let started: { stream: ReturnType<Anthropic['messages']['stream']>; iterator: AsyncIterator<Anthropic.MessageStreamEvent>; first: IteratorResult<Anthropic.MessageStreamEvent> };
    try {
      started = await startWith(buildParams());
    } catch (e) {
      if (fallbackParams && isSchemaRejection(e)) {
        if (schemaName) this.unstrictSchemas.add(schemaName);
        started = await startWith(fallbackParams());
      } else {
        throw e;
      }
    }

    const textOf = (event: Anthropic.MessageStreamEvent): StreamChunk | undefined =>
      event.type === 'content_block_delta' && event.delta.type === 'text_delta' ? { type: 'text', text: event.delta.text } : undefined;

    try {
      let current = started.first;
      while (!current.done) {
        const chunk = textOf(current.value);
        if (chunk) yield chunk;
        current = await started.iterator.next();
      }
      const final = await started.stream.finalMessage();
      if (final.stop_reason === 'refusal') throw new AIError('REFUSAL', 'Model menolak permintaan ini');
      yield { type: 'done', usage: toUsage(final.usage), stopReason: (final.stop_reason ?? 'end_turn') as StopReason };
    } catch (e) {
      throw mapAnthropicError(e);
    }
  }

  async testKey(signal?: AbortSignal): Promise<TestResult> {
    try {
      await this.run(() => this.client.models.list({ limit: 1 }, { signal }), signal);
      return { ok: true };
    } catch (e) {
      const err = mapAnthropicError(e);
      if (err.code === 'AUTH_INVALID') return { ok: false, reason: 'error.secrets.invalidKey' };
      if (err.code === 'RATE_LIMITED') return { ok: true }; // key sah, hanya sedang dibatasi
      return { ok: false, reason: 'error.secrets.testFailed' };
    }
  }
}
