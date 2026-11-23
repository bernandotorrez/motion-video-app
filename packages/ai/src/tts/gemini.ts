import { GoogleGenAI } from '@google/genai';
import { AIError } from '../providers/errors';
import { mapGoogleError } from '../providers/google';
import { isAllowedProviderBaseUrl, noRedirectFetch } from '../providers/http';
import { withRetry, type RetryOptions } from '../providers/retry';
import type { TestResult } from '../providers/types';
import { normalizeTtsText } from './normalize';
import { proportionalWordTimings, type SynthesizeRequest, type SynthesizeResult, type TtsProvider, type Voice } from './types';

export interface GeminiTtsProviderOptions {
  apiKey: string;
  model?: string;
  baseURL?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  retry?: Pick<RetryOptions, 'maxAttempts' | 'baseDelayMs' | 'maxDelayMs' | 'sleep' | 'random' | 'onRetry'>;
}

export const GEMINI_TTS_DEFAULT_MODEL = 'gemini-2.5-flash-preview-tts';

export const GEMINI_VOICES: readonly Voice[] = [
  { id: 'Kore', name: 'Kore (Tegas & Jelas)', language: 'multilingual', gender: 'female' },
  { id: 'Puck', name: 'Puck (Ramah & Ceria)', language: 'multilingual', gender: 'male' },
  { id: 'Charon', name: 'Charon (Informatif)', language: 'multilingual', gender: 'male' },
  { id: 'Fenrir', name: 'Fenrir (Antusias)', language: 'multilingual', gender: 'male' },
  { id: 'Aoede', name: 'Aoede (Hangat)', language: 'multilingual', gender: 'female' },
  { id: 'Zephyr', name: 'Zephyr (Ringan)', language: 'multilingual', gender: 'female' },
  { id: 'Leda', name: 'Leda (Tenang)', language: 'multilingual', gender: 'female' },
  { id: 'Orus', name: 'Orus (Berwibawa)', language: 'multilingual', gender: 'male' },
];

/** Membungkus data PCM 16-bit little-endian dengan header RIFF WAV standar agar bisa diputar & dibaca ffprobe. */
export function wrapPcmAsWav(pcm: Buffer, sampleRate = 24_000, channels = 1, bitsPerSample = 16): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // subchunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function wavDurationSec(buf: Buffer): number | undefined {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF') return undefined;
  const byteRate = buf.readUInt32LE(28);
  const dataLen = buf.readUInt32LE(40);
  if (byteRate <= 0) return undefined;
  return dataLen / byteRate;
}

function sampleRateFromMime(mimeType: string): number {
  const m = /rate=(\d+)/i.exec(mimeType);
  return m ? Number(m[1]) : 24_000;
}

/** Adapter Gemini TTS (`docs/04 §5`, T-098) memakai `@google/genai` + pembagian waktu kata proporsional suku kata. */
export class GeminiTtsProvider implements TtsProvider {
  readonly id = 'gemini' as const;
  private readonly client: GoogleGenAI;
  private readonly model: string;
  private readonly retry: GeminiTtsProviderOptions['retry'];

  constructor(options: GeminiTtsProviderOptions) {
    if (options.baseURL && !isAllowedProviderBaseUrl(options.baseURL)) {
      throw new AIError('BAD_REQUEST', 'baseUrl Gemini TTS tidak valid');
    }
    this.model = options.model ?? GEMINI_TTS_DEFAULT_MODEL;
    this.retry = options.retry;
    this.client = new GoogleGenAI({
      apiKey: options.apiKey,
      httpOptions: {
        fetch: noRedirectFetch(options.fetch ?? globalThis.fetch.bind(globalThis)),
        retryOptions: { attempts: 1 },
        ...(options.baseURL ? { baseUrl: options.baseURL } : {}),
        ...(options.timeoutMs ? { timeout: options.timeoutMs } : {}),
      },
    });
  }

  async listVoices(): Promise<Voice[]> {
    return [...GEMINI_VOICES];
  }

  async synthesize(req: SynthesizeRequest, signal?: AbortSignal): Promise<SynthesizeResult> {
    const normalized = normalizeTtsText(req.text, req.language);
    if (!normalized) {
      throw new AIError('BAD_REQUEST', 'Teks narasi kosong setelah normalisasi');
    }

    const paceHint =
      req.speed >= 1.15
        ? 'Speak slightly faster than normal: '
        : req.speed <= 0.85
          ? 'Speak slightly slower and clearly: '
          : '';

    const res = await withRetry(
      async () => {
        try {
          return await this.client.models.generateContent({
            model: this.model,
            contents: `${paceHint}${normalized}`,
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: req.voiceId || 'Kore' },
                },
              },
              ...(signal ? { abortSignal: signal } : {}),
            },
          });
        } catch (e) {
          throw mapGoogleError(e);
        }
      },
      { ...this.retry, signal },
    );

    const parts = res.candidates?.[0]?.content?.parts ?? [];
    const inline = parts.find((p) => p.inlineData?.data)?.inlineData;
    if (!inline?.data) {
      throw new AIError('INVALID_OUTPUT', 'Respons TTS Gemini tidak memuat data audio');
    }

    const rawBytes = Buffer.from(inline.data, 'base64');
    const mime = inline.mimeType ?? 'audio/L16;codec=pcm;rate=24000';
    const audio = rawBytes.toString('ascii', 0, 4) === 'RIFF'
      ? rawBytes
      : wrapPcmAsWav(rawBytes, sampleRateFromMime(mime));

    const durationSec = wavDurationSec(audio) ?? Math.max(0.5, normalized.split(/\s+/).length / 2.6 / Math.max(0.7, req.speed));
    const words = proportionalWordTimings(normalized, durationSec);

    return {
      audio,
      mime: 'audio/wav',
      words,
      durationSec,
    };
  }

  async testKey(signal?: AbortSignal): Promise<TestResult> {
    try {
      await withRetry(
        async () => {
          try {
            const pager = await this.client.models.list({ config: { pageSize: 1 }, ...(signal ? { abortSignal: signal } : {}) });
            return pager.page;
          } catch (e) {
            throw mapGoogleError(e);
          }
        },
        { ...this.retry, signal },
      );
      return { ok: true };
    } catch (e) {
      const err = mapGoogleError(e);
      if (err.code === 'AUTH_INVALID') return { ok: false, reason: 'error.secrets.invalidKey' };
      if (err.code === 'RATE_LIMITED') return { ok: true };
      return { ok: false, reason: 'error.secrets.testFailed' };
    }
  }
}
