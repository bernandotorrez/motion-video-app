import { AIError } from '../providers/errors';
import { mapHttpStatusError, mapNetworkError, noRedirectFetch } from '../providers/http';
import { withRetry, type RetryOptions } from '../providers/retry';
import type { TestResult } from '../providers/types';
import { normalizeTtsText } from './normalize';
import type { SynthesizeRequest, SynthesizeResult, TtsProvider, Voice, WordTiming } from './types';

export interface ElevenLabsProviderOptions {
  apiKey: string;
  baseUrl?: string;
  modelId?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  retry?: Pick<RetryOptions, 'maxAttempts' | 'baseDelayMs' | 'maxDelayMs' | 'sleep' | 'random' | 'onRetry'>;
}

interface ElevenLabsVoicesResponse {
  voices?: {
    voice_id?: string;
    name?: string;
    labels?: { language?: string; gender?: string; accent?: string };
    preview_url?: string;
  }[];
}

interface ElevenLabsAlignment {
  characters?: string[];
  character_start_times_seconds?: number[];
  character_end_times_seconds?: number[];
}

interface ElevenLabsTimestampResponse {
  audio_base64?: string;
  alignment?: ElevenLabsAlignment;
  normalized_alignment?: ElevenLabsAlignment;
}

/** Mengubah alignment per karakter ElevenLabs menjadi timing per kata (`WordTiming[]`). */
export function alignmentToWords(alignment: ElevenLabsAlignment | undefined): WordTiming[] {
  if (!alignment?.characters || !alignment.character_start_times_seconds || !alignment.character_end_times_seconds) {
    return [];
  }
  const chars = alignment.characters;
  const starts = alignment.character_start_times_seconds;
  const ends = alignment.character_end_times_seconds;
  const words: WordTiming[] = [];

  let currentWord = '';
  let wordStart: number | undefined;
  let wordEnd = 0;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i] ?? '';
    const st = starts[i] ?? wordEnd;
    const en = ends[i] ?? st;

    if (/\s/.test(ch)) {
      if (currentWord.length > 0 && wordStart !== undefined) {
        words.push({ word: currentWord, startSec: wordStart, endSec: Math.max(wordStart, wordEnd) });
        currentWord = '';
        wordStart = undefined;
      }
      continue;
    }

    if (wordStart === undefined) wordStart = st;
    currentWord += ch;
    wordEnd = en;
  }

  if (currentWord.length > 0 && wordStart !== undefined) {
    words.push({ word: currentWord, startSec: wordStart, endSec: Math.max(wordStart, wordEnd) });
  }
  return words;
}

const normalizeGender = (raw: string | undefined): Voice['gender'] => {
  if (!raw) return undefined;
  const low = raw.toLowerCase();
  if (low === 'male' || low === 'm') return 'male';
  if (low === 'female' || low === 'f') return 'female';
  return 'neutral';
};

/** Adapter ElevenLabs TTS (`docs/04 §5`, T-097). */
export class ElevenLabsTtsProvider implements TtsProvider {
  readonly id = 'elevenlabs' as const;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly modelId: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  private readonly retry: ElevenLabsProviderOptions['retry'];

  constructor(options: ElevenLabsProviderOptions) {
    this.apiKey = options.apiKey.trim();
    this.baseUrl = (options.baseUrl ?? 'https://api.elevenlabs.io/v1').replace(/\/+$/, '');
    this.modelId = options.modelId ?? 'eleven_multilingual_v2';
    this.fetchFn = noRedirectFetch(options.fetch ?? globalThis.fetch.bind(globalThis));
    this.timeoutMs = options.timeoutMs ?? 60_000;
    this.retry = options.retry;
  }

  private async request(path: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
    return withRetry(
      async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), this.timeoutMs);
        const onAbort = () => controller.abort(signal?.reason);
        if (signal) {
          if (signal.aborted) controller.abort(signal.reason);
          else signal.addEventListener('abort', onAbort, { once: true });
        }
        try {
          const res = await this.fetchFn(`${this.baseUrl}${path}`, {
            ...init,
            headers: {
              'xi-api-key': this.apiKey,
              ...(init.headers as Record<string, string> | undefined),
            },
            signal: controller.signal,
          });
          if (!res.ok) {
            const msg = await res.text().catch(() => '');
            throw mapHttpStatusError(res.status, msg, res.headers);
          }
          return res;
        } catch (e) {
          throw mapNetworkError(e);
        } finally {
          clearTimeout(timer);
          signal?.removeEventListener('abort', onAbort);
        }
      },
      { ...this.retry, signal },
    );
  }

  async listVoices(lang?: string, signal?: AbortSignal): Promise<Voice[]> {
    const res = await this.request('/voices', { method: 'GET' }, signal);
    const data = (await res.json()) as ElevenLabsVoicesResponse;
    const all = (data.voices ?? [])
      .filter((v): v is Required<Pick<typeof v, 'voice_id' | 'name'>> & typeof v => Boolean(v.voice_id && v.name))
      .map((v): Voice => {
        const gender = normalizeGender(v.labels?.gender);
        return {
          id: v.voice_id,
          name: v.name,
          language: v.labels?.language ?? 'multilingual',
          ...(gender ? { gender } : {}),
          ...(v.preview_url ? { previewUrl: v.preview_url } : {}),
        };
      });
    if (!lang) return all;
    const prefix = lang.toLowerCase().slice(0, 2);
    const matched = all.filter((v) => v.language.toLowerCase().startsWith(prefix) || v.language === 'multilingual');
    return matched.length > 0 ? matched : all;
  }

  async synthesize(req: SynthesizeRequest, signal?: AbortSignal): Promise<SynthesizeResult> {
    const normalized = normalizeTtsText(req.text, req.language);
    if (!normalized) {
      throw new AIError('BAD_REQUEST', 'Teks narasi kosong setelah normalisasi');
    }
    const speed = Math.min(1.2, Math.max(0.7, req.speed));
    const res = await this.request(
      `/text-to-speech/${encodeURIComponent(req.voiceId)}/with-timestamps`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          text: normalized,
          model_id: this.modelId,
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
            speed,
          },
        }),
      },
      signal,
    );
    const data = (await res.json()) as ElevenLabsTimestampResponse;
    if (!data.audio_base64) {
      throw new AIError('INVALID_OUTPUT', 'Respons TTS ElevenLabs tidak memuat audio_base64');
    }
    const audio = Buffer.from(data.audio_base64, 'base64');
    const words = alignmentToWords(data.alignment ?? data.normalized_alignment);
    const durationSec = words.length > 0 ? words[words.length - 1]!.endSec : undefined;
    return {
      audio,
      mime: 'audio/mpeg',
      ...(words.length > 0 ? { words } : {}),
      ...(durationSec !== undefined ? { durationSec } : {}),
    };
  }

  async testKey(signal?: AbortSignal): Promise<TestResult> {
    try {
      await this.request('/voices', { method: 'GET' }, signal);
      return { ok: true };
    } catch (e) {
      const err = mapNetworkError(e);
      if (err.code === 'AUTH_INVALID') return { ok: false, reason: 'error.secrets.invalidKey' };
      if (err.code === 'RATE_LIMITED') return { ok: true };
      return { ok: false, reason: 'error.secrets.testFailed' };
    }
  }
}
