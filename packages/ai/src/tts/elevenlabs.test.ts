import { describe, expect, it, vi } from 'vitest';
import { alignmentToWords, ElevenLabsTtsProvider } from './elevenlabs';

function mockFetch(responder: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; method: string; headers: Headers; body: unknown; redirect: RequestInit['redirect'] }[] = [];
  const fn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      redirect: init?.redirect,
    });
    return responder(String(input), init);
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

describe('ElevenLabsTtsProvider (T-097)', () => {
  it('listVoices memfilter bahasa bila tersedia dan memetakan Voice[]', async () => {
    const m = mockFetch(() =>
      json(200, {
        voices: [
          { voice_id: 'v1', name: 'Sari', labels: { language: 'id', gender: 'female' }, preview_url: 'https://example.com/p.mp3' },
          { voice_id: 'v2', name: 'Alex', labels: { language: 'en', gender: 'male' } },
        ],
      }),
    );
    const tts = new ElevenLabsTtsProvider({ apiKey: 'xi-key-1234', fetch: m.fetch });
    const idVoices = await tts.listVoices('id');
    expect(idVoices).toEqual([{ id: 'v1', name: 'Sari', language: 'id', gender: 'female', previewUrl: 'https://example.com/p.mp3' }]);
    expect(m.calls[0]!.headers.get('xi-api-key')).toBe('xi-key-1234');
    expect(m.calls[0]!.redirect).toBe('manual');
  });

  it('alignmentToWords menggabungkan karakter dan spasi menjadi WordTiming[]', () => {
    const words = alignmentToWords({
      characters: ['H', 'a', 'l', 'o', ' ', 'b', 'i', 'r', 'u'],
      character_start_times_seconds: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4],
      character_end_times_seconds: [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.48],
    });
    expect(words).toEqual([
      { word: 'Halo', startSec: 0, endSec: 0.2 },
      { word: 'biru', startSec: 0.25, endSec: 0.48 },
    ]);
  });

  it('synthesize mengirim teks ternormalisasi ke /with-timestamps dan mengembalikan MP3 + WordTiming[]', async () => {
    const m = mockFetch(() =>
      json(200, {
        audio_base64: Buffer.from('FAKE_MP3_BYTES').toString('base64'),
        alignment: {
          characters: ['d', 'u', 'a', ' ', 'r', 'i', 'b', 'u'],
          character_start_times_seconds: [0, 0.1, 0.2, 0.3, 0.35, 0.45, 0.55, 0.65],
          character_end_times_seconds: [0.1, 0.2, 0.3, 0.35, 0.45, 0.55, 0.65, 0.8],
        },
      }),
    );
    const tts = new ElevenLabsTtsProvider({ apiKey: 'xi-key-1234', fetch: m.fetch });
    const res = await tts.synthesize({ text: '**Rp 2.000**', voiceId: 'v1', speed: 1, language: 'id' });
    expect(res.mime).toBe('audio/mpeg');
    expect(res.audio.toString()).toBe('FAKE_MP3_BYTES');
    expect(res.words).toEqual([
      { word: 'dua', startSec: 0, endSec: 0.3 },
      { word: 'ribu', startSec: 0.35, endSec: 0.8 },
    ]);
    expect(res.durationSec).toBe(0.8);
    expect((m.calls[0]!.body as { text: string }).text).toBe('dua ribu rupiah');
  });

  it('memetakan 401 menjadi invalidKey di testKey dan mengulang 429', async () => {
    const authFail = mockFetch(() => json(401, { detail: { message: 'Invalid key' } }));
    const p1 = new ElevenLabsTtsProvider({ apiKey: 'bad', fetch: authFail.fetch });
    expect(await p1.testKey()).toEqual({ ok: false, reason: 'error.secrets.invalidKey' });

    let n = 0;
    const rateRetry = mockFetch(() => {
      n += 1;
      return n === 1 ? json(429, { detail: 'rate limit' }, { 'retry-after': '0' }) : json(200, { voices: [] });
    });
    const p2 = new ElevenLabsTtsProvider({
      apiKey: 'ok',
      fetch: rateRetry.fetch,
      retry: { sleep: async () => {}, random: () => 1, baseDelayMs: 1 },
    });
    expect(await p2.testKey()).toEqual({ ok: true });
    expect(n).toBe(2);
  });
});
