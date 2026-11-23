import { describe, expect, it, vi } from 'vitest';
import { GeminiTtsProvider, GEMINI_VOICES, wrapPcmAsWav } from './gemini';

function mockFetch(responder: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; body: unknown }[] = [];
  const fn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
    return responder(String(input), init);
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

describe('GeminiTtsProvider (T-098)', () => {
  it('listVoices menyediakan daftar suara bawaan Gemini yang valid', async () => {
    const tts = new GeminiTtsProvider({ apiKey: 'AIza-test' });
    const voices = await tts.listVoices();
    expect(voices).toHaveLength(GEMINI_VOICES.length);
    expect(voices.some((v) => v.id === 'Kore')).toBe(true);
  });

  it('synthesize membungkus PCM mentah sebagai WAV RIFF dan menghitung timing kata proporsional suku kata', async () => {
    // 1 detik audio 24kHz 16-bit mono = 48000 byte
    const pcm = Buffer.alloc(48_000, 0);
    const m = mockFetch(() =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcm.toString('base64') } }],
              },
              finishReason: 'STOP',
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const tts = new GeminiTtsProvider({ apiKey: 'AIza-test', fetch: m.fetch });
    const res = await tts.synthesize({ text: 'Langit biru cerah sekali', voiceId: 'Kore', speed: 1, language: 'id' });
    expect(res.mime).toBe('audio/wav');
    expect(res.audio.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(res.durationSec).toBeCloseTo(1, 2);
    expect(res.words).toHaveLength(4);
    expect(res.words![0]!.startSec).toBe(0);
    expect(res.words![3]!.endSec).toBeCloseTo(1, 2);
    // Kata bersuku kata lebih banyak ("sekali" = 3) lebih panjang durasinya daripada "biru" (2)
    const spanBiru = res.words![1]!.endSec - res.words![1]!.startSec;
    const spanSekali = res.words![3]!.endSec - res.words![3]!.startSec;
    expect(spanSekali).toBeGreaterThan(spanBiru);
  });

  it('wrapPcmAsWav menghasilkan header RIFF WAV 44 byte yang akurat', () => {
    const wav = wrapPcmAsWav(Buffer.alloc(4800), 24000, 1, 16);
    expect(wav.length).toBe(44 + 4800);
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt32LE(40)).toBe(4800);
  });
});
