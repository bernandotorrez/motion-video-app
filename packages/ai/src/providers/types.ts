import type { z } from 'zod';

/** Id adapter (protokol); profil kustom memakai adapter ini lewat `AIProfile` (docs/04 §1.4). */
export type ProviderId = 'anthropic' | 'google' | 'openai-compat';

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface ProviderCapabilities {
  streaming: boolean;
  /** Urutan terbaik → terburuk. */
  structured: 'json_schema' | 'json_object' | 'prompt_only';
  vision: boolean;
  /** Dipakai Cek Fakta. */
  webSearch: boolean;
  promptCaching: boolean;
  contextTokens?: number;
  pricing?: { inputPerMTok: number; outputPerMTok: number; currency: 'USD' };
}

export interface ModelInfo {
  id: string;
  displayName: string;
  contextTokens?: number;
  maxOutputTokens?: number;
}

/** Hasil uji key. `reason` = kunci i18n. */
export interface TestResult {
  ok: boolean;
  reason?: string;
}

export interface SystemBlock {
  text: string;
  /** Blok statis (aturan, katalog, tema) ditandai agar generasi paralel memakai cache yang sama. */
  cacheable?: boolean;
}

export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image'; mediaType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'; dataBase64: string };

export interface Message {
  role: 'user' | 'assistant';
  content: string | ContentPart[];
}

export interface ChatRequest {
  model: string;
  system?: SystemBlock[];
  messages: Message[];
  maxTokens: number;
  effort?: Effort;
}

export interface StructuredRequest<T> extends ChatRequest {
  /** Skema Zod; adapter mengubahnya menjadi JSON Schema. Hasil TIDAK divalidasi di sini (pipeline yang memvalidasi agar bisa REPAIR). */
  schema: z.ZodType<T>;
  schemaName: string;
}

export interface Usage {
  input: number;
  output: number;
  cacheRead?: number;
  cacheWrite?: number;
}

export type StopReason = 'end_turn' | 'max_tokens' | 'stop_sequence' | 'refusal' | (string & {});

export interface StructuredResult {
  /** Hasil `JSON.parse` dari teks keluaran, BELUM divalidasi; `undefined` bila bukan JSON valid (lihat `rawText`). */
  data: unknown;
  rawText: string;
  usage: Usage;
  stopReason: StopReason;
}

export type StreamChunk =
  | { type: 'text'; text: string }
  | { type: 'done'; usage: Usage; stopReason: StopReason };

export interface LLMProvider {
  readonly id: ProviderId;
  readonly capabilities: ProviderCapabilities;
  listModels(signal?: AbortSignal): Promise<ModelInfo[]>;
  stream(req: ChatRequest, signal?: AbortSignal): AsyncIterable<StreamChunk>;
  /** Seperti `structured`, tetapi teks JSON mengalir bertahap (untuk storyboard yang muncul satu per satu). */
  streamStructured<T>(req: StructuredRequest<T>, signal?: AbortSignal): AsyncIterable<StreamChunk>;
  structured<T>(req: StructuredRequest<T>, signal?: AbortSignal): Promise<StructuredResult>;
  testKey(signal?: AbortSignal): Promise<TestResult>;
  probe?(signal?: AbortSignal): Promise<ProviderCapabilities>;
}
