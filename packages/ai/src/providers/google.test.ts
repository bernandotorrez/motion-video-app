import { LLMScene } from '@gerak/scene-spec';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { AIError } from './errors';
import { GoogleProvider } from './google';

interface Call {
  url: string;
  method: string;
  headers: Headers;
  body: Record<string, unknown> | undefined;
  redirect: RequestInit['redirect'];
}

function mockFetch(responder: (call: Call, n: number) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const raw = init?.body;
    const call: Call = {
      url: String(input),
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body: typeof raw === 'string' ? (JSON.parse(raw) as Record<string, unknown>) : undefined,
      redirect: init?.redirect,
    };
    calls.push(call);
    return responder(call, calls.length);
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

const candidateOk = (text: string, finishReason = 'STOP') => ({
  candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason }],
  usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 30, cachedContentTokenCount: 40 },
});

const KEY = 'AIzaSyTEST_FAKE_KEY_1234567890';
const Schema = z.object({ a: z.number() });

describe('GoogleProvider (T-051)', () => {
  it('mengirim responseJsonSchema (dengan $ref, tidak di-inline) + responseMimeType JSON & memakai x-goog-api-key + redirect manual', async () => {
    const m = mockFetch((call) => {
      if (call.url.includes(':generateContent')) {
        return json(200, candidateOk('{"a":42}'));
      }
      return json(404, { error: { message: 'not found' } });
    });

    const p = new GoogleProvider({
      apiKey: KEY,
      fetch: m.fetch,
      retry: { sleep: async () => {}, random: () => 1, baseDelayMs: 1 },
    });
    const res = await p.structured({
      model: 'gemini-2.5-pro',
      maxTokens: 1000,
      schema: LLMScene,
      schemaName: 'LLMScene',
      system: [{ text: 'aturan pendek' }],
      messages: [{ role: 'user', content: 'buatkan adegan' }],
    });

    expect(res.stopReason).toBe('end_turn');
    expect(res.usage).toEqual({ input: 80, output: 30, cacheRead: 40 });
    expect(m.calls).toHaveLength(1);
    const call = m.calls[0]!;
    expect(call.redirect).toBe('manual');
    expect(call.headers.get('x-goog-api-key')).toBe(KEY);
    const genCfg = call.body?.['generationConfig'] as Record<string, unknown>;
    expect(genCfg['responseMimeType']).toBe('application/json');
    expect(genCfg['responseJsonSchema']).toBeDefined();
    // $defs dan $ref tetap dipertahankan (tidak di-inline)
    expect(JSON.stringify(genCfg['responseJsonSchema'])).toContain('$ref');
  });

  it('degradasi otomatis ke json_object bila endpoint menolak "too many states for serving"', async () => {
    let attempt = 0;
    const m = mockFetch(() => {
      attempt += 1;
      if (attempt === 1) {
        return json(400, { error: { code: 400, message: 'The specified schema produces a constraint that has too many states for serving' } });
      }
      return json(200, candidateOk('{"a":9}'));
    });

    const p = new GoogleProvider({ apiKey: KEY, fetch: m.fetch, retry: { sleep: async () => {}, random: () => 1, baseDelayMs: 1 } });
    const res = await p.structured({
      model: 'gemini-2.5-pro',
      maxTokens: 500,
      schema: Schema,
      schemaName: 'Test',
      messages: [{ role: 'user', content: 'halo' }],
    });

    expect(res.data).toEqual({ a: 9 });
    expect(p.capabilities.structured).toBe('json_object');
    const secondCfg = m.calls[1]!.body?.['generationConfig'] as Record<string, unknown>;
    expect(secondCfg['responseJsonSchema']).toBeUndefined();
    expect(secondCfg['responseMimeType']).toBe('application/json');
  });

  it('context caching otomatis untuk blok system cacheable >= minCacheChars dan berbagi di cacheNames', async () => {
    let cacheCalls = 0;
    const m = mockFetch((call) => {
      if (call.url.includes('/cachedContents')) {
        cacheCalls += 1;
        return json(200, { name: 'cachedContents/cache_abc' });
      }
      return json(200, candidateOk('{"a":1}'));
    });

    const p = new GoogleProvider({ apiKey: KEY, minCacheChars: 20, fetch: m.fetch });
    const req = {
      model: 'gemini-2.5-pro',
      maxTokens: 200,
      schema: Schema,
      schemaName: 'Test',
      system: [{ text: 'system prompt yang panjang untuk dicache', cacheable: true }, { text: 'konteks tambahan' }],
      messages: [{ role: 'user' as const, content: 'a' }],
    };

    await p.structured(req);
    await p.structured(req);
    expect(cacheCalls).toBe(1);
    const genCalls = m.calls.filter((c) => c.url.includes(':generateContent'));
    expect(genCalls).toHaveLength(2);
    expect(genCalls[0]!.body?.['cachedContent']).toBe('cachedContents/cache_abc');
  });

  it('listModels & testKey memetakan respons dan error 401 dengan benar', async () => {
    const okMock = mockFetch(() =>
      json(200, {
        models: [
          { name: 'models/gemini-2.5-pro', displayName: 'Gemini 2.5 Pro', inputTokenLimit: 1048576, outputTokenLimit: 65536, supportedGenerationMethods: ['generateContent'] },
          { name: 'models/embedding-001', displayName: 'Embed', supportedGenerationMethods: ['embedContent'] },
        ],
      }),
    );
    const okProvider = new GoogleProvider({ apiKey: KEY, fetch: okMock.fetch });
    const models = await okProvider.listModels();
    expect(models).toEqual([{ id: 'gemini-2.5-pro', displayName: 'Gemini 2.5 Pro', contextTokens: 1048576, maxOutputTokens: 65536 }]);
    expect(await okProvider.testKey()).toEqual({ ok: true });

    const errMock = mockFetch(() => json(401, { error: { code: 401, message: 'API key not valid' } }));
    const badProvider = new GoogleProvider({ apiKey: 'bad', fetch: errMock.fetch });
    expect(await badProvider.testKey()).toEqual({ ok: false, reason: 'error.secrets.invalidKey' });
  });

  it('finishReason SAFETY dipetakan ke REFUSAL dan redirect 302 ditolak sebagai BAD_REQUEST', async () => {
    const safetyMock = mockFetch(() => json(200, candidateOk('', 'SAFETY')));
    const p1 = new GoogleProvider({ apiKey: KEY, fetch: safetyMock.fetch });
    await expect(p1.structured({ model: 'gemini-2.5-flash', maxTokens: 100, schema: Schema, schemaName: 'T', messages: [{ role: 'user', content: 'x' }] }))
      .rejects.toMatchObject({ code: 'REFUSAL' } satisfies Partial<AIError>);

    const redirMock = mockFetch(() => new Response(null, { status: 302, headers: { location: 'https://evil.example' } }));
    const p2 = new GoogleProvider({ apiKey: KEY, fetch: redirMock.fetch });
    await expect(p2.structured({ model: 'gemini-2.5-flash', maxTokens: 100, schema: Schema, schemaName: 'T', messages: [{ role: 'user', content: 'x' }] }))
      .rejects.toMatchObject({ code: 'BAD_REQUEST' } satisfies Partial<AIError>);
  });

  it('streamStructured mengalirkan teks bertahap + ringkasan done', async () => {
    const sse = [
      `data: ${JSON.stringify(candidateOk('{"a":'))}\n\n`,
      `data: ${JSON.stringify(candidateOk('7}', 'STOP'))}\n\n`,
    ].join('');
    const m = mockFetch(() => new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } }));
    const p = new GoogleProvider({ apiKey: KEY, fetch: m.fetch });
    const chunks = [];
    for await (const c of p.streamStructured({ model: 'gemini-2.5-flash', maxTokens: 100, schema: Schema, schemaName: 'T', messages: [{ role: 'user', content: 'go' }] })) {
      chunks.push(c);
    }
    expect(chunks.filter((c) => c.type === 'text').map((c) => (c.type === 'text' ? c.text : '')).join('')).toBe('{"a":7}');
    expect(chunks.at(-1)).toMatchObject({ type: 'done', stopReason: 'end_turn' });
  });
});
