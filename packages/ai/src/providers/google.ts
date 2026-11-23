import { createHash } from 'node:crypto';
import { ApiError, FinishReason, GoogleGenAI, type Content, type GenerateContentConfig, type GenerateContentResponse, type Part } from '@google/genai';
import { toLLMJsonSchema } from '@gerak/scene-spec';
import { AIError } from './errors';
import { isAllowedProviderBaseUrl, mapHttpStatusError, mapNetworkError, noRedirectFetch, parseStructuredText } from './http';
import { withRetry, type RetryOptions } from './retry';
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

export interface GoogleProviderOptions {
  apiKey: string;
  baseURL?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** Minimum panjang karakter blok sistem cacheable sebelum membuat context cache Gemini (default 8192). */
  minCacheChars?: number;
  retry?: Pick<RetryOptions, 'maxAttempts' | 'baseDelayMs' | 'maxDelayMs' | 'sleep' | 'random' | 'onRetry'>;
}

const DEFAULT_CAPABILITIES: ProviderCapabilities = {
  streaming: true,
  structured: 'json_schema',
  vision: true,
  webSearch: false,
  promptCaching: true,
  contextTokens: 1_048_576,
};

const TOO_MANY_STATES = /too many states|states for serving|schema.*complex|nesting depth/i;
const REFUSAL_REASONS = new Set<string>([
  FinishReason.SAFETY,
  FinishReason.RECITATION,
  FinishReason.BLOCKLIST,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.SPII,
  FinishReason.IMAGE_SAFETY,
]);

export function mapGoogleError(e: unknown): AIError {
  if (e instanceof AIError) return e;
  if (e instanceof ApiError) {
    return mapHttpStatusError(e.status, e.message);
  }
  if (typeof e === 'object' && e !== null && 'cause' in e && (e as { cause?: unknown }).cause instanceof AIError) {
    return (e as { cause: AIError }).cause;
  }
  return mapNetworkError(e);
}

const toPart = (p: ContentPart): Part =>
  p.type === 'text' ? { text: p.text } : { inlineData: { mimeType: p.mediaType, data: p.dataBase64 } };

const toContents = (messages: Message[]): Content[] =>
  messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: typeof m.content === 'string' ? [{ text: m.content }] : m.content.map(toPart),
  }));

const toUsage = (u: GenerateContentResponse['usageMetadata'] | undefined): Usage => {
  const prompt = u?.promptTokenCount ?? 0;
  const cached = u?.cachedContentTokenCount ?? 0;
  const output = (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0);
  return {
    input: Math.max(0, prompt - cached),
    output,
    ...(cached > 0 ? { cacheRead: cached } : {}),
  };
};

const toStopReason = (reason: string | undefined): StopReason => {
  if (!reason || reason === FinishReason.STOP) return 'end_turn';
  if (reason === FinishReason.MAX_TOKENS) return 'max_tokens';
  if (REFUSAL_REASONS.has(reason)) return 'refusal';
  return reason.toLowerCase();
};

const responseText = (res: GenerateContentResponse): string => {
  const parts = res.candidates?.[0]?.content?.parts ?? [];
  return parts.flatMap((p) => (typeof p.text === 'string' && !p.thought ? [p.text] : [])).join('');
};

function effortBudget(effort: ChatRequest['effort']): number | undefined {
  switch (effort) {
    case 'low':
      return 0;
    case 'medium':
      return 2048;
    case 'high':
    case 'xhigh':
    case 'max':
      return 8192;
    default:
      return undefined;
  }
}

/**
 * Adapter Google Gemini via `@google/genai` (docs/04 §1.2).
 * Memakai `responseJsonSchema` (mempertahankan `$defs`/`$ref`, tanpa inline) dengan degradasi otomatis
 * ke `json_object` bila endpoint menolak skema ("too many states for serving").
 */
export class GoogleProvider implements LLMProvider {
  readonly id = 'google' as const;
  private _capabilities: ProviderCapabilities = { ...DEFAULT_CAPABILITIES };
  private readonly client: GoogleGenAI;
  private readonly retry: GoogleProviderOptions['retry'];
  private readonly minCacheChars: number;
  private readonly cacheNames = new Map<string, string>();
  private readonly pendingCaches = new Map<string, Promise<string | undefined>>();

  constructor(options: GoogleProviderOptions) {
    if (options.baseURL && !isAllowedProviderBaseUrl(options.baseURL)) {
      throw new AIError('BAD_REQUEST', 'baseUrl Google tidak valid');
    }
    this.retry = options.retry;
    this.minCacheChars = options.minCacheChars ?? 8192;
    this.client = new GoogleGenAI({
      apiKey: options.apiKey,
      httpOptions: {
        fetch: noRedirectFetch(options.fetch ?? globalThis.fetch.bind(globalThis)),
        retryOptions: { attempts: 1 }, // Retry terpusat di `withRetry`
        ...(options.baseURL ? { baseUrl: options.baseURL } : {}),
        ...(options.timeoutMs ? { timeout: options.timeoutMs } : {}),
      },
    });
  }

  get capabilities(): ProviderCapabilities {
    return this._capabilities;
  }

  private run<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    return withRetry(
      async () => {
        try {
          return await fn();
        } catch (e) {
          throw mapGoogleError(e);
        }
      },
      { ...this.retry, signal },
    );
  }

  private async resolveCachedContent(model: string, blocks: SystemBlock[] | undefined, signal?: AbortSignal): Promise<{ cachedContent?: string; systemInstruction?: string }> {
    if (!blocks || blocks.length === 0) return {};
    const cacheableText = blocks
      .filter((b) => b.cacheable)
      .map((b) => b.text)
      .join('\n\n');
    const dynamicText = blocks
      .filter((b) => !b.cacheable)
      .map((b) => b.text)
      .join('\n\n');
    const fullSystem = blocks.map((b) => b.text).join('\n\n');

    if (cacheableText.length < this.minCacheChars) {
      return { systemInstruction: fullSystem };
    }

    const hash = createHash('sha256').update(`${model}\0${cacheableText}`).digest('hex');
    const existing = this.cacheNames.get(hash);
    if (existing) {
      return {
        cachedContent: existing,
        ...(dynamicText ? { systemInstruction: dynamicText } : {}),
      };
    }

    let pending = this.pendingCaches.get(hash);
    if (!pending) {
      pending = (async () => {
        try {
          const created = await this.client.caches.create({
            model,
            config: {
              systemInstruction: cacheableText,
              ttl: '300s',
              ...(signal ? { abortSignal: signal } : {}),
            },
          });
          if (created.name) {
            this.cacheNames.set(hash, created.name);
            return created.name;
          }
        } catch {
          // Cache terlalu kecil atau tidak didukung model/mock: lanjutkan tanpa context cache.
        }
        return undefined;
      })();
      this.pendingCaches.set(hash, pending);
    }

    const name = await pending;
    this.pendingCaches.delete(hash);
    if (name) {
      return {
        cachedContent: name,
        ...(dynamicText ? { systemInstruction: dynamicText } : {}),
      };
    }
    return { systemInstruction: fullSystem };
  }

  private async buildConfig(
    req: ChatRequest,
    options: { schema?: Record<string, unknown>; schemaName?: string; mode?: ProviderCapabilities['structured']; signal?: AbortSignal },
  ): Promise<GenerateContentConfig> {
    const sys = await this.resolveCachedContent(req.model, req.system, options.signal);
    const config: GenerateContentConfig = {
      maxOutputTokens: req.maxTokens,
      ...(options.signal ? { abortSignal: options.signal } : {}),
      ...(sys.cachedContent ? { cachedContent: sys.cachedContent } : {}),
    };

    const budget = effortBudget(req.effort);
    if (budget !== undefined) {
      config.thinkingConfig = { thinkingBudget: budget };
    }

    if (options.schema && options.mode) {
      config.responseMimeType = 'application/json';
      if (options.mode === 'json_schema') {
        config.responseJsonSchema = options.schema;
        if (sys.systemInstruction) config.systemInstruction = sys.systemInstruction;
      } else {
        const schemaGuide = `Kembalikan hanya JSON valid tanpa teks tambahan sesuai skema ${options.schemaName ?? 'Output'}: ${JSON.stringify(options.schema)}`;
        config.systemInstruction = sys.systemInstruction ? `${sys.systemInstruction}\n\n${schemaGuide}` : schemaGuide;
      }
    } else if (sys.systemInstruction) {
      config.systemInstruction = sys.systemInstruction;
    }

    return config;
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    return this.run(async () => {
      const out: ModelInfo[] = [];
      const pager = await this.client.models.list({ config: { pageSize: 100 }, ...(signal ? { abortSignal: signal } : {}) });
      for await (const m of pager) {
        const rawName = m.name ?? '';
        const id = rawName.replace(/^models\//, '');
        if (!id) continue;
        if (m.supportedActions && m.supportedActions.length > 0 && !m.supportedActions.includes('generateContent')) continue;
        out.push({
          id,
          displayName: m.displayName ?? id,
          ...(typeof m.inputTokenLimit === 'number' ? { contextTokens: m.inputTokenLimit } : {}),
          ...(typeof m.outputTokenLimit === 'number' ? { maxOutputTokens: m.outputTokenLimit } : {}),
        });
      }
      return out;
    }, signal);
  }

  async structured<T>(req: StructuredRequest<T>, signal?: AbortSignal): Promise<StructuredResult> {
    const schema = toLLMJsonSchema(req.schema, 'google') as Record<string, unknown>;
    const contents = toContents(req.messages);

    const invoke = async (mode: ProviderCapabilities['structured']) => {
      const config = await this.buildConfig(req, { schema, schemaName: req.schemaName, mode, signal });
      return this.run(() => this.client.models.generateContent({ model: req.model, contents, config }), signal);
    };

    let mode = this._capabilities.structured;
    let res: GenerateContentResponse;
    try {
      res = await invoke(mode);
    } catch (e) {
      if (mode === 'json_schema' && e instanceof AIError && e.code === 'BAD_REQUEST' && TOO_MANY_STATES.test(e.message)) {
        // Degradasi otomatis bila Gemini menolak kompleksitas JSON Schema ("too many states for serving").
        mode = 'json_object';
        this._capabilities = { ...this._capabilities, structured: 'json_object' };
        res = await invoke(mode);
      } else {
        throw e;
      }
    }

    const finishReason = res.candidates?.[0]?.finishReason;
    if (finishReason && REFUSAL_REASONS.has(finishReason)) {
      throw new AIError('REFUSAL', 'Model menolak permintaan ini');
    }

    const rawText = responseText(res);
    return {
      data: parseStructuredText(rawText, mode),
      rawText,
      usage: toUsage(res.usageMetadata),
      stopReason: toStopReason(finishReason),
    };
  }

  stream(req: ChatRequest, signal?: AbortSignal): AsyncIterable<StreamChunk> {
    return this.streamFrom(req, undefined, signal);
  }

  streamStructured<T>(req: StructuredRequest<T>, signal?: AbortSignal): AsyncIterable<StreamChunk> {
    const schema = toLLMJsonSchema(req.schema, 'google') as Record<string, unknown>;
    return this.streamFrom(req, { schema, schemaName: req.schemaName }, signal);
  }

  private async *streamFrom(
    req: ChatRequest,
    structuredOpts: { schema: Record<string, unknown>; schemaName: string } | undefined,
    signal?: AbortSignal,
  ): AsyncIterable<StreamChunk> {
    const contents = toContents(req.messages);
    const startStream = async (mode: ProviderCapabilities['structured']) => {
      const config = await this.buildConfig(req, {
        ...(structuredOpts ? { schema: structuredOpts.schema, schemaName: structuredOpts.schemaName, mode } : {}),
        signal,
      });
      return this.run(async () => {
        const stream = await this.client.models.generateContentStream({ model: req.model, contents, config });
        const iterator = stream[Symbol.asyncIterator]();
        const first = await iterator.next();
        return { iterator, first };
      }, signal);
    };

    let started: { iterator: AsyncIterator<GenerateContentResponse>; first: IteratorResult<GenerateContentResponse> };
    try {
      started = await startStream(this._capabilities.structured);
    } catch (e) {
      if (structuredOpts && this._capabilities.structured === 'json_schema' && e instanceof AIError && e.code === 'BAD_REQUEST' && TOO_MANY_STATES.test(e.message)) {
        this._capabilities = { ...this._capabilities, structured: 'json_object' };
        started = await startStream('json_object');
      } else {
        throw e;
      }
    }

    let lastUsage: Usage = { input: 0, output: 0 };
    let lastReason: string | undefined;

    try {
      let current = started.first;
      while (!current.done) {
        const res = current.value;
        const finishReason = res.candidates?.[0]?.finishReason;
        if (finishReason) {
          if (REFUSAL_REASONS.has(finishReason)) {
            throw new AIError('REFUSAL', 'Model menolak permintaan ini');
          }
          lastReason = finishReason;
        }
        if (res.usageMetadata) lastUsage = toUsage(res.usageMetadata);
        const text = responseText(res);
        if (text) yield { type: 'text', text };
        current = await started.iterator.next();
      }
      yield { type: 'done', usage: lastUsage, stopReason: toStopReason(lastReason) };
    } catch (e) {
      throw mapGoogleError(e);
    }
  }

  async testKey(signal?: AbortSignal): Promise<TestResult> {
    try {
      await this.run(async () => {
        const pager = await this.client.models.list({ config: { pageSize: 1 }, ...(signal ? { abortSignal: signal } : {}) });
        return pager.page;
      }, signal);
      return { ok: true };
    } catch (e) {
      const err = mapGoogleError(e);
      if (err.code === 'AUTH_INVALID') return { ok: false, reason: 'error.secrets.invalidKey' };
      if (err.code === 'RATE_LIMITED') return { ok: true };
      return { ok: false, reason: 'error.secrets.testFailed' };
    }
  }
}
