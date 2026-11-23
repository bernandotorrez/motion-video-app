import { toLLMJsonSchema } from '@gerak/scene-spec';
import { AIError } from './errors';
import {
  isAllowedProviderBaseUrl,
  iterSseData,
  mapHttpStatusError,
  mapNetworkError,
  noRedirectFetch,
  parseStructuredText,
  sanitizeExtraHeaders,
} from './http';
import { withRetry, type RetryOptions } from './retry';
import type {
  ChatRequest,
  ContentPart,
  LLMProvider,
  ModelInfo,
  ProviderCapabilities,
  StopReason,
  StreamChunk,
  StructuredRequest,
  StructuredResult,
  TestResult,
  Usage,
} from './types';

export interface OpenAICompatProviderOptions {
  apiKey: string;
  baseUrl: string;
  extraHeaders?: Record<string, string>;
  capabilities?: Partial<ProviderCapabilities>;
  fetch?: typeof fetch;
  timeoutMs?: number;
  retry?: Pick<RetryOptions, 'maxAttempts' | 'baseDelayMs' | 'maxDelayMs' | 'sleep' | 'random' | 'onRetry'>;
}

export interface DiscoveredOpenAIModel extends ModelInfo {
  supportsVision?: boolean;
  pricing?: { inputPerMTok: number; outputPerMTok: number; currency: 'USD' };
}

interface OpenAIContentText {
  type: 'text';
  text: string;
}

interface OpenAIContentImage {
  type: 'image_url';
  image_url: { url: string };
}

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | (OpenAIContentText | OpenAIContentImage)[];
}

interface OpenAIUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  prompt_tokens_details?: { cached_tokens?: number };
}

interface OpenAIChoice {
  finish_reason?: string | null;
  message?: { content?: string | null; refusal?: string | null };
  delta?: { content?: string | null; refusal?: string | null };
}

interface OpenAIChatResponse {
  choices?: OpenAIChoice[];
  usage?: OpenAIUsage;
  error?: { message?: string };
}

const DEFAULT_CAPABILITIES: ProviderCapabilities = {
  streaming: true,
  structured: 'json_schema',
  vision: true,
  webSearch: false,
  promptCaching: false,
};

const FORMAT_UNSUPPORTED = /response_format|json_schema|structured|json mode|not supported|unsupported/i;

function toUsage(u: OpenAIUsage | undefined): Usage {
  const cached = u?.prompt_tokens_details?.cached_tokens ?? 0;
  const prompt = u?.prompt_tokens ?? 0;
  return {
    input: Math.max(0, prompt - cached),
    output: u?.completion_tokens ?? 0,
    ...(cached > 0 ? { cacheRead: cached } : {}),
  };
}

function toStopReason(reason: string | null | undefined): StopReason {
  if (!reason || reason === 'stop') return 'end_turn';
  if (reason === 'length') return 'max_tokens';
  if (reason === 'content_filter') return 'refusal';
  return reason;
}

function toOpenAIPart(p: ContentPart): OpenAIContentText | OpenAIContentImage {
  return p.type === 'text'
    ? { type: 'text', text: p.text }
    : { type: 'image_url', image_url: { url: `data:${p.mediaType};base64,${p.dataBase64}` } };
}

function toOpenAIMessages(req: ChatRequest, extraSystem?: string): OpenAIMessage[] {
  const sysParts = [...(req.system?.map((s) => s.text) ?? []), ...(extraSystem ? [extraSystem] : [])].filter(Boolean);
  const out: OpenAIMessage[] = [];
  if (sysParts.length > 0) {
    out.push({ role: 'system', content: sysParts.join('\n\n') });
  }
  for (const m of req.messages) {
    out.push({
      role: m.role,
      content: typeof m.content === 'string' ? m.content : m.content.map(toOpenAIPart),
    });
  }
  return out;
}

/** Parsing model `/models` standar OpenAI + metadata OpenRouter (`context_length`, `pricing`). */
export function parseOpenAIModelList(raw: unknown): DiscoveredOpenAIModel[] {
  const items = Array.isArray((raw as { data?: unknown[] } | null)?.data)
    ? ((raw as { data: Record<string, unknown>[] }).data)
    : Array.isArray(raw)
      ? (raw as Record<string, unknown>[])
      : [];
  const out: DiscoveredOpenAIModel[] = [];
  for (const item of items) {
    const id = typeof item['id'] === 'string' ? item['id'] : undefined;
    if (!id) continue;
    const displayName = typeof item['name'] === 'string' ? item['name'] : id;
    const ctx = typeof item['context_length'] === 'number'
      ? item['context_length']
      : typeof item['max_context_length'] === 'number'
        ? item['max_context_length']
        : undefined;
    const topProv = item['top_provider'] as Record<string, unknown> | undefined;
    const maxOut = typeof topProv?.['max_completion_tokens'] === 'number'
      ? topProv['max_completion_tokens']
      : typeof item['max_output_tokens'] === 'number'
        ? item['max_output_tokens']
        : undefined;
    const arch = item['architecture'] as Record<string, unknown> | undefined;
    const inputMods = Array.isArray(arch?.['input_modalities']) ? arch['input_modalities'] : [];
    const supportsVision = inputMods.includes('image') || String(arch?.['modality'] ?? '').includes('image');

    let pricing: DiscoveredOpenAIModel['pricing'];
    const pObj = item['pricing'] as Record<string, unknown> | undefined;
    if (pObj) {
      const pIn = Number(pObj['prompt']);
      const pOut = Number(pObj['completion']);
      if (Number.isFinite(pIn) && Number.isFinite(pOut) && pIn >= 0 && pOut >= 0) {
        // OpenRouter melaporkan USD per token; ubah menjadi USD per 1M token.
        pricing = {
          inputPerMTok: pIn < 0.01 ? pIn * 1_000_000 : pIn,
          outputPerMTok: pOut < 0.01 ? pOut * 1_000_000 : pOut,
          currency: 'USD',
        };
      }
    }

    out.push({
      id,
      displayName,
      ...(ctx !== undefined ? { contextTokens: ctx } : {}),
      ...(maxOut !== undefined ? { maxOutputTokens: maxOut } : {}),
      ...(supportsVision ? { supportsVision: true } : {}),
      ...(pricing ? { pricing } : {}),
    });
  }
  return out;
}

/**
 * Adapter penyedia kustom protokol `openai-chat` (OpenRouter, gateway kompatibel OpenAI, Ollama/LM Studio lokal).
 * Mematuhi keamanan docs/04 §1.4: HTTPS wajib kecuali localhost, no-redirect fetch, allowlist header,
 * tanpa parameter khusus Claude, serta degradasi `json_schema` -> `json_object` -> `prompt_only`.
 */
export class OpenAICompatProvider implements LLMProvider {
  readonly id = 'openai-compat' as const;
  private _capabilities: ProviderCapabilities;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly extraHeaders: Record<string, string>;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  private readonly retry: OpenAICompatProviderOptions['retry'];

  constructor(options: OpenAICompatProviderOptions) {
    if (!isAllowedProviderBaseUrl(options.baseUrl)) {
      throw new AIError('BAD_REQUEST', 'baseUrl penyedia kustom harus https:// (atau http:// untuk localhost)');
    }
    this.apiKey = options.apiKey.trim();
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.extraHeaders = sanitizeExtraHeaders(options.extraHeaders);
    this.fetchFn = noRedirectFetch(options.fetch ?? globalThis.fetch.bind(globalThis));
    this.timeoutMs = options.timeoutMs ?? 120_000;
    this.retry = options.retry;
    this._capabilities = { ...DEFAULT_CAPABILITIES, ...options.capabilities };
  }

  get capabilities(): ProviderCapabilities {
    return this._capabilities;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    return {
      ...this.extraHeaders,
      ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
      ...extra,
    };
  }

  private combineSignal(signal?: AbortSignal): { signal: AbortSignal; cleanup: () => void } {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), this.timeoutMs);
    const onAbort = () => controller.abort(signal?.reason);
    if (signal) {
      if (signal.aborted) controller.abort(signal.reason);
      else signal.addEventListener('abort', onAbort, { once: true });
    }
    return {
      signal: controller.signal,
      cleanup: () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      },
    };
  }

  private async request(path: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
    return withRetry(
      async () => {
        const combined = this.combineSignal(signal);
        try {
          const res = await this.fetchFn(`${this.baseUrl}${path}`, { ...init, signal: combined.signal });
          if (!res.ok) {
            const text = await res.text().catch(() => '');
            throw mapHttpStatusError(res.status, text, res.headers, res.headers.get('x-request-id') ?? undefined);
          }
          return res;
        } catch (e) {
          throw mapNetworkError(e);
        } finally {
          combined.cleanup();
        }
      },
      { ...this.retry, signal },
    );
  }

  private structuredBody(
    req: StructuredRequest<unknown>,
    mode: ProviderCapabilities['structured'],
    stream: boolean,
  ): Record<string, unknown> {
    const schema = toLLMJsonSchema(req.schema, 'anthropic') as Record<string, unknown>;
    let extraSystem: string | undefined;
    let responseFormat: Record<string, unknown> | undefined;

    if (mode === 'json_schema') {
      responseFormat = {
        type: 'json_schema',
        json_schema: { name: req.schemaName, strict: true, schema },
      };
    } else if (mode === 'json_object') {
      responseFormat = { type: 'json_object' };
      extraSystem = `Kembalikan hanya objek JSON valid tanpa teks tambahan sesuai skema ${req.schemaName}: ${JSON.stringify(schema)}`;
    } else {
      extraSystem = `PENTING: Keluaran HARUS berupa satu objek JSON valid saja (tanpa markdown atau penjelasan) sesuai skema ${req.schemaName}: ${JSON.stringify(schema)}`;
    }

    return {
      model: req.model,
      max_tokens: req.maxTokens,
      stream,
      messages: toOpenAIMessages(req, extraSystem),
      ...(responseFormat ? { response_format: responseFormat } : {}),
    };
  }

  async discoverModels(signal?: AbortSignal): Promise<DiscoveredOpenAIModel[]> {
    const res = await this.request('/models', { method: 'GET', headers: this.headers() }, signal);
    const json = (await res.json()) as unknown;
    return parseOpenAIModelList(json);
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    return this.discoverModels(signal);
  }

  async structured<T>(req: StructuredRequest<T>, signal?: AbortSignal): Promise<StructuredResult> {
    const modes: ProviderCapabilities['structured'][] =
      this._capabilities.structured === 'json_schema'
        ? ['json_schema', 'json_object', 'prompt_only']
        : this._capabilities.structured === 'json_object'
          ? ['json_object', 'prompt_only']
          : ['prompt_only'];

    let lastErr: unknown;
    let usedMode: ProviderCapabilities['structured'] = modes[0]!;
    let payload: OpenAIChatResponse | undefined;

    for (let i = 0; i < modes.length; i++) {
      const mode = modes[i]!;
      usedMode = mode;
      const body = this.structuredBody(req as StructuredRequest<unknown>, mode, false);
      try {
        const res = await this.request(
          '/chat/completions',
          { method: 'POST', headers: this.headers({ 'content-type': 'application/json' }), body: JSON.stringify(body) },
          signal,
        );
        payload = (await res.json()) as OpenAIChatResponse;
        this._capabilities = { ...this._capabilities, structured: mode };
        break;
      } catch (e) {
        lastErr = e;
        const canFallback =
          i < modes.length - 1 &&
          e instanceof AIError &&
          e.code === 'BAD_REQUEST' &&
          FORMAT_UNSUPPORTED.test(e.message);
        if (!canFallback) throw e;
      }
    }

    if (!payload) throw lastErr;
    const choice = payload.choices?.[0];
    if (choice?.message?.refusal || choice?.finish_reason === 'content_filter') {
      throw new AIError('REFUSAL', choice?.message?.refusal ?? 'Model menolak permintaan ini');
    }
    const rawText = choice?.message?.content ?? '';
    return {
      data: parseStructuredText(rawText, usedMode),
      rawText,
      usage: toUsage(payload.usage),
      stopReason: toStopReason(choice?.finish_reason),
    };
  }

  stream(req: ChatRequest, signal?: AbortSignal): AsyncIterable<StreamChunk> {
    const body = {
      model: req.model,
      max_tokens: req.maxTokens,
      stream: this._capabilities.streaming,
      messages: toOpenAIMessages(req),
    };
    return this.streamFrom(body, signal);
  }

  streamStructured<T>(req: StructuredRequest<T>, signal?: AbortSignal): AsyncIterable<StreamChunk> {
    const body = this.structuredBody(req as StructuredRequest<unknown>, this._capabilities.structured, this._capabilities.streaming);
    return this.streamFrom(body, signal);
  }

  private async *streamFrom(body: Record<string, unknown>, signal?: AbortSignal): AsyncIterable<StreamChunk> {
    const res = await this.request(
      '/chat/completions',
      { method: 'POST', headers: this.headers({ 'content-type': 'application/json' }), body: JSON.stringify(body) },
      signal,
    );

    const contentType = res.headers.get('content-type') ?? '';
    if (!res.body || !contentType.includes('text/event-stream')) {
      const json = (await res.json()) as OpenAIChatResponse;
      const choice = json.choices?.[0];
      if (choice?.message?.refusal || choice?.finish_reason === 'content_filter') {
        throw new AIError('REFUSAL', choice?.message?.refusal ?? 'Model menolak permintaan ini');
      }
      const text = choice?.message?.content ?? '';
      if (text) yield { type: 'text', text };
      yield { type: 'done', usage: toUsage(json.usage), stopReason: toStopReason(choice?.finish_reason) };
      return;
    }

    let lastUsage: Usage = { input: 0, output: 0 };
    let lastReason: string | null | undefined;

    for await (const raw of iterSseData(res.body)) {
      let chunk: OpenAIChatResponse;
      try {
        chunk = JSON.parse(raw) as OpenAIChatResponse;
      } catch {
        continue;
      }
      if (chunk.usage) lastUsage = toUsage(chunk.usage);
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      if (choice.delta?.refusal) {
        throw new AIError('REFUSAL', choice.delta.refusal);
      }
      if (choice.finish_reason) {
        if (choice.finish_reason === 'content_filter') {
          throw new AIError('REFUSAL', 'Model menolak permintaan ini');
        }
        lastReason = choice.finish_reason;
      }
      const text = choice.delta?.content;
      if (text) yield { type: 'text', text };
    }

    yield { type: 'done', usage: lastUsage, stopReason: toStopReason(lastReason) };
  }

  async testKey(signal?: AbortSignal): Promise<TestResult> {
    try {
      await this.discoverModels(signal);
      return { ok: true };
    } catch (e) {
      const err = mapNetworkError(e);
      if (err.code === 'AUTH_INVALID') return { ok: false, reason: 'error.secrets.invalidKey' };
      if (err.code === 'RATE_LIMITED') return { ok: true };
      return { ok: false, reason: 'error.secrets.testFailed' };
    }
  }
}
