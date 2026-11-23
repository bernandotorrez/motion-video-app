import { LLMScene } from '@gerak/scene-spec';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AnthropicProvider, mapAnthropicError } from './anthropic';
import { AIError } from './errors';
import { parseRetryAfter, withRetry } from './retry';

// ---------- mock HTTP ----------
interface Call {
  url: string;
  method: string;
  headers: Headers;
  body: Record<string, unknown> | undefined;
  redirect: RequestInit['redirect'];
}
type Responder = (call: Call, n: number) => Response | Promise<Response>;

function mockFetch(responder: Responder | Responder[]) {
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
    const r = Array.isArray(responder) ? (responder[Math.min(calls.length - 1, responder.length - 1)] as Responder) : responder;
    return r(call, calls.length);
  });
  return { fetch: fn as unknown as typeof fetch, calls, fn };
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const apiError = (status: number, type: string, message: string, headers: Record<string, string> = {}) =>
  json(status, { type: 'error', error: { type, message }, request_id: 'req_test123' }, headers);

interface SseOptions {
  text?: string[];
  stopReason?: string;
  usage?: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
}
function sse({ text = ['{"a":1}'], stopReason = 'end_turn', usage = { input_tokens: 10, output_tokens: 5 } }: SseOptions = {}): Response {
  const ev = (type: string, data: unknown) => `event: ${type}\ndata: ${JSON.stringify({ type, ...(data as object) })}\n\n`;
  const body = [
    ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { ...usage, output_tokens: 1 } } }),
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
    ...text.map((t) => ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: t } })),
    ev('content_block_stop', { index: 0 }),
    ev('message_delta', { delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: usage.output_tokens } }),
    ev('message_stop', {}),
  ].join('');
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

const KEY = 'sk-ant-api03-RAHASIA-1234567890';
const sleeps: number[] = [];
const make = (responder: Responder | Responder[], retry: Record<string, unknown> = {}) => {
  sleeps.length = 0;
  const m = mockFetch(responder);
  const provider = new AnthropicProvider({
    apiKey: KEY,
    fetch: m.fetch,
    retry: { sleep: async (ms: number) => void sleeps.push(ms), random: () => 1, baseDelayMs: 1000, ...retry },
  });
  return { ...m, provider };
};

const schema = z.object({ a: z.number() });
const req = (extra: Record<string, unknown> = {}) => ({
  model: 'claude-sonnet-5-5', maxTokens: 1000, schema, schemaName: 'Tes',
  system: [{ text: 'aturan statis', cacheable: true }, { text: 'variabel' }],
  messages: [{ role: 'user' as const, content: 'halo' }], ...extra,
});

describe('structured — permintaan', () => {
  it('tidak mengirim parameter terlarang; memakai output_config.format json_schema + effort; system dengan cache_control', async () => {
    const { provider, calls } = make(() => sse());
    await provider.structured(req({ effort: 'high' }));
    const body = calls[0]!.body!;
    for (const forbidden of ['temperature', 'top_p', 'top_k', 'thinking', 'budget_tokens', 'tool_choice', 'tools', 'output_format']) {
      expect(body, forbidden).not.toHaveProperty(forbidden);
    }
    expect(body).toMatchObject({
      model: 'claude-sonnet-5-5', max_tokens: 1000, stream: true,
      output_config: { effort: 'high', format: { type: 'json_schema', schema: { type: 'object', properties: { a: expect.anything() } } } },
      messages: [{ role: 'user', content: 'halo' }],
    });
    expect(body['system']).toEqual([
      { type: 'text', text: 'aturan statis', cache_control: { type: 'ephemeral' } },
      { type: 'text', text: 'variabel' },
    ]);
  });

  it('key dikirim sebagai Authorization: Bearer (SDK 1.x), endpoint resmi, dan redirect dimatikan (manual)', async () => {
    const { provider, calls } = make(() => sse());
    await provider.structured(req());
    expect(calls[0]!.url).toBe('https://api.anthropic.com/v1/messages');
    expect(calls[0]!.headers.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(calls[0]!.redirect).toBe('manual');
  });

  it('effort dan format tidak dikirim bila tidak diminta (chat biasa)', async () => {
    const { provider, calls } = make(() => sse({ text: ['halo'] }));
    for await (const _ of provider.stream({ model: 'claude-haiku-5-5', maxTokens: 10, messages: [{ role: 'user', content: 'hai' }] })) void _;
    expect(calls[0]!.body).not.toHaveProperty('output_config');
  });

  it('gambar frame dikirim sebagai blok image base64 (CRITIC)', async () => {
    const { provider, calls } = make(() => sse());
    await provider.structured(req({ messages: [{ role: 'user', content: [{ type: 'text', text: 'nilai' }, { type: 'image', mediaType: 'image/png', dataBase64: 'QUJD' }] }] }));
    expect(calls[0]!.body!['messages']).toEqual([{ role: 'user', content: [{ type: 'text', text: 'nilai' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QUJD' } }] }]);
  });

  it('LLMScene (nyata) dikonversi ke JSON Schema Anthropic tanpa oneOf/prefixItems/rekursi dan dikirim utuh', async () => {
    const { provider, calls } = make(() => sse());
    await provider.structured(req({ schema: LLMScene, schemaName: 'LLMScene' }));
    const text = JSON.stringify(calls[0]!.body);
    expect(text.length).toBeGreaterThan(5_000);
    expect(text).not.toContain('"minimum"');
    expect(text).not.toContain('"maxLength"');
    expect(text).not.toContain('"minItems"');
    expect(text).not.toContain('"oneOf"');
    expect(text).not.toContain('"prefixItems"');
  });

  it('400 penolakan kompleksitas grammar pada LLMScene otomatis jatuh ke mode prompt JSON, menjaga cache system[0], dan tidak memengaruhi skema kecil', async () => {
    const { provider, calls } = make([
      () => apiError(400, 'invalid_request_error', 'The compiled grammar is too large, which would cause performance issues.'),
      () => sse({ text: ['```json\n{"a":9}\n```'] }),
      () => sse({ text: ['{"a":10}'] }),
      () => sse({ text: ['{"ok":true}'] }),
    ]);
    const r1 = await provider.structured(req({ schema: LLMScene, schemaName: 'LLMScene', effort: 'high' }));
    expect(r1.data).toEqual({ a: 9 });
    expect(calls).toHaveLength(2);
    expect(calls[0]!.body!['output_config']).toHaveProperty('format');
    expect(calls[1]!.body!['output_config']).toEqual({ effort: 'high' });
    // Blok system[0] tetap identik dengan cache_control agar prompt cache antar adegan tetap kena.
    expect((calls[1]!.body!['system'] as unknown[])[0]).toEqual({ type: 'text', text: 'aturan statis', cache_control: { type: 'ephemeral' } });

    // Permintaan LLMScene kedua langsung memakai mode prompt tanpa membuang satu panggilan 400 lagi.
    const r2 = await provider.structured(req({ schema: LLMScene, schemaName: 'LLMScene' }));
    expect(r2.data).toEqual({ a: 10 });
    expect(calls).toHaveLength(3);
    expect(calls[2]!.body).not.toHaveProperty('output_config');

    // Skema kecil yang berbeda tetap memakai strict output_config.format.
    await provider.structured(req({ schema: z.object({ ok: z.boolean() }), schemaName: 'Probe' }));
    expect(calls).toHaveLength(4);
    expect(calls[3]!.body!['output_config']).toHaveProperty('format');
  });

  it('streamStructured juga jatuh ke mode prompt JSON saat 400 penolakan kompleksitas skema', async () => {
    const { provider, calls } = make([
      () => apiError(400, 'invalid_request_error', 'Schema is too complex for compilation'),
      () => sse({ text: ['{"a":1}'] }),
    ]);
    const chunks = [];
    for await (const c of provider.streamStructured(req({ schema: LLMScene, schemaName: 'LLMScene', effort: 'medium' }))) chunks.push(c);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.body!['output_config']).toEqual({ effort: 'medium' });
    expect(chunks.at(-1)).toMatchObject({ type: 'done' });
  });
});

describe('structured — hasil', () => {
  it('mengurai JSON, mengembalikan rawText dan usage termasuk token cache (baca & tulis)', async () => {
    const { provider } = make(() => sse({ text: ['{"a":', '42}'], usage: { input_tokens: 120, output_tokens: 33, cache_read_input_tokens: 4000, cache_creation_input_tokens: 800 } }));
    const r = await provider.structured(req());
    expect(r.data).toEqual({ a: 42 });
    expect(r.rawText).toBe('{"a":42}');
    expect(r.stopReason).toBe('end_turn');
    expect(r.usage).toEqual({ input: 120, output: 33, cacheRead: 4000, cacheWrite: 800 });
  });

  it('usage tanpa cache tidak memuat kunci cache', async () => {
    const { provider } = make(() => sse({ usage: { input_tokens: 5, output_tokens: 6 } }));
    expect((await provider.structured(req())).usage).toEqual({ input: 5, output: 6 });
  });

  it('data BELUM divalidasi: nilai bertipe salah tetap dikembalikan agar pipeline bisa REPAIR', async () => {
    const { provider } = make(() => sse({ text: ['{"a":"bukan angka"}'] }));
    expect((await provider.structured(req())).data).toEqual({ a: 'bukan angka' });
  });

  it('keluaran terpotong (max_tokens): data undefined, rawText dan stopReason dikembalikan, tanpa error', async () => {
    const { provider } = make(() => sse({ text: ['{"a":'], stopReason: 'max_tokens' }));
    const r = await provider.structured(req());
    expect(r).toMatchObject({ data: undefined, rawText: '{"a":', stopReason: 'max_tokens' });
  });

  it('stop_reason refusal → AIError REFUSAL sebelum isi dibaca, tidak diulang', async () => {
    const { provider, calls } = make(() => sse({ text: ['{"a":1}'], stopReason: 'refusal' }));
    await expect(provider.structured(req())).rejects.toMatchObject({ code: 'REFUSAL', retryable: false });
    expect(calls).toHaveLength(1);
  });
});

describe('pemetaan error & percobaan ulang', () => {
  it('401 → AUTH_INVALID, tidak diulang, pesan tidak memuat key', async () => {
    const { provider, calls } = make(() => apiError(401, 'authentication_error', 'invalid x-api-key'));
    const err = (await provider.structured(req()).catch((e: unknown) => e)) as AIError;
    expect(err).toBeInstanceOf(AIError);
    expect(err).toMatchObject({ code: 'AUTH_INVALID', status: 401, retryable: false });
    expect(err.message).not.toContain('RAHASIA');
    expect(err.message).not.toContain(KEY);
    expect(calls).toHaveLength(1);
    expect(sleeps).toEqual([]);
  });

  it('403 → AUTH_INVALID; 402 → QUOTA_EXCEEDED; 400 → BAD_REQUEST (tanpa ulang); 404 → BAD_REQUEST', async () => {
    for (const [status, code] of [[403, 'AUTH_INVALID'], [402, 'QUOTA_EXCEEDED'], [400, 'BAD_REQUEST'], [404, 'BAD_REQUEST'], [413, 'BAD_REQUEST']] as const) {
      const { provider, calls } = make(() => apiError(status, 'x', 'ditolak'));
      await expect(provider.structured(req())).rejects.toMatchObject({ code, status, retryable: false });
      expect(calls).toHaveLength(1);
    }
  });

  it('429 + retry-after (detik) DIHORMATI: menunggu persis 2000 ms lalu berhasil', async () => {
    const { provider, calls } = make([() => apiError(429, 'rate_limit_error', 'terlalu cepat', { 'retry-after': '2' }), () => sse()]);
    const r = await provider.structured(req());
    expect(r.data).toEqual({ a: 1 });
    expect(calls).toHaveLength(2);
    expect(sleeps).toEqual([2000]);
  });

  it('429 + retry-after-ms diprioritaskan atas retry-after', async () => {
    const { provider } = make([() => apiError(429, 'rate_limit_error', 'x', { 'retry-after-ms': '750', 'retry-after': '9' }), () => sse()]);
    await provider.structured(req());
    expect(sleeps).toEqual([750]);
  });

  it('429 dengan retry-after melebihi batas (60 dtk) → gagal cepat dengan retryAfterMs untuk UI', async () => {
    const { provider, calls } = make(() => apiError(429, 'rate_limit_error', 'x', { 'retry-after': '120' }));
    await expect(provider.structured(req())).rejects.toMatchObject({ code: 'RATE_LIMITED', retryable: true, retryAfterMs: 120_000 });
    expect(calls).toHaveLength(1);
    expect(sleeps).toEqual([]);
  });

  it('429 batas pengeluaran/kredit → QUOTA_EXCEEDED, tidak diulang', async () => {
    const { provider, calls } = make(() => apiError(429, 'rate_limit_error', 'You have reached your monthly spend limit'));
    await expect(provider.structured(req())).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED', retryable: false });
    expect(calls).toHaveLength(1);
  });

  it('529/500 tanpa retry-after: backoff eksponensial (1000, 2000) lalu berhasil', async () => {
    const { provider, calls } = make([() => apiError(529, 'overloaded_error', 'sibuk'), () => apiError(500, 'api_error', 'internal'), () => sse()]);
    await provider.structured(req());
    expect(calls).toHaveLength(3);
    expect(sleeps).toEqual([1000, 2000]);
  });

  it('jitter: random=0 → 0,5× dari backoff', async () => {
    const { provider } = make([() => apiError(500, 'api_error', 'x'), () => sse()], { random: () => 0 });
    await provider.structured(req());
    expect(sleeps).toEqual([500]);
  });

  it('5xx terus-menerus: berhenti setelah maxAttempts dengan PROVIDER_UNAVAILABLE retryable', async () => {
    const { provider, calls } = make(() => apiError(503, 'api_error', 'mati'), { maxAttempts: 3 });
    await expect(provider.structured(req())).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE', retryable: true, status: 503 });
    expect(calls).toHaveLength(3);
    expect(sleeps).toHaveLength(2);
  });

  it('kegagalan jaringan (fetch melempar) → NETWORK_OFFLINE, diulang lalu menyerah', async () => {
    const { provider, calls } = make(() => { throw new TypeError('fetch failed'); }, { maxAttempts: 2 });
    await expect(provider.structured(req())).rejects.toMatchObject({ code: 'NETWORK_OFFLINE', retryable: true });
    expect(calls).toHaveLength(2);
  });

  it('redirect 3xx ke host lain TIDAK diikuti: BAD_REQUEST, hanya satu permintaan', async () => {
    const { provider, calls } = make(() => new Response(null, { status: 307, headers: { location: 'https://evil.example/v1/messages' } }));
    await expect(provider.structured(req())).rejects.toMatchObject({ code: 'BAD_REQUEST', retryable: false });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.redirect).toBe('manual');
  });

  it('dibatalkan sebelum mulai → CANCELLED, tanpa permintaan', async () => {
    const { provider, calls } = make(() => sse());
    const ac = new AbortController();
    ac.abort();
    await expect(provider.structured(req(), ac.signal)).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(calls).toHaveLength(0);
  });

  it('dibatalkan saat menunggu retry-after → CANCELLED', async () => {
    const ac = new AbortController();
    const m = mockFetch(() => apiError(429, 'rate_limit_error', 'x', { 'retry-after': '5' }));
    const provider = new AnthropicProvider({
      apiKey: KEY, fetch: m.fetch,
      retry: { sleep: async (_ms, signal) => { ac.abort(); if (signal?.aborted) throw new AIError('CANCELLED', 'Dibatalkan'); } },
    });
    await expect(provider.structured(req(), ac.signal)).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(m.calls).toHaveLength(1);
  });
});

describe('stream', () => {
  it('menghasilkan potongan teks lalu done dengan usage', async () => {
    const { provider } = make(() => sse({ text: ['Hal', 'o ', 'dunia'], usage: { input_tokens: 7, output_tokens: 9, cache_read_input_tokens: 100 } }));
    const chunks = [];
    for await (const c of provider.stream({ model: 'claude-haiku-5-5', maxTokens: 50, messages: [{ role: 'user', content: 'hai' }] })) chunks.push(c);
    expect(chunks.filter((c) => c.type === 'text').map((c) => (c as { text: string }).text).join('')).toBe('Halo dunia');
    expect(chunks.at(-1)).toEqual({ type: 'done', usage: { input: 7, output: 9, cacheRead: 100 }, stopReason: 'end_turn' });
  });

  it('429 sebelum aliran dimulai diulang (sampai peristiwa pertama)', async () => {
    const { provider, calls } = make([() => apiError(429, 'rate_limit_error', 'x', { 'retry-after': '1' }), () => sse({ text: ['ok'] })]);
    const out: string[] = [];
    for await (const c of provider.stream({ model: 'm', maxTokens: 5, messages: [{ role: 'user', content: 'x' }] })) if (c.type === 'text') out.push(c.text);
    expect(out).toEqual(['ok']);
    expect(calls).toHaveLength(2);
    expect(sleeps).toEqual([1000]);
  });

  it('refusal pada aliran → AIError REFUSAL', async () => {
    const { provider } = make(() => sse({ text: [''], stopReason: 'refusal' }));
    const run = async () => { for await (const _ of provider.stream({ model: 'm', maxTokens: 5, messages: [{ role: 'user', content: 'x' }] })) void _; };
    await expect(run()).rejects.toMatchObject({ code: 'REFUSAL' });
  });
});

describe('listModels & testKey', () => {
  const page = (ids: string[], hasMore = false, lastId?: string) =>
    json(200, { data: ids.map((id) => ({ id, type: 'model', display_name: `Model ${id}`, created_at: '2026-01-01T00:00:00Z', max_input_tokens: 200000, max_tokens: 64000 })), has_more: hasMore, first_id: ids[0], last_id: lastId ?? ids.at(-1) });

  it('daftar model dengan paginasi otomatis', async () => {
    const { provider, calls } = make([() => page(['a', 'b'], true), () => page(['c'])]);
    const models = await provider.listModels();
    expect(models.map((m) => m.id)).toEqual(['a', 'b', 'c']);
    expect(models[0]).toEqual({ id: 'a', displayName: 'Model a', contextTokens: 200000, maxOutputTokens: 64000 });
    expect(calls[1]!.url).toContain('after_id=b');
  });

  it('testKey: valid → ok; 401 → invalidKey; jaringan mati → testFailed; 429 → tetap ok (key sah)', async () => {
    expect(await make(() => page(['a'])).provider.testKey()).toEqual({ ok: true });
    expect(await make(() => apiError(401, 'authentication_error', 'bad')).provider.testKey()).toEqual({ ok: false, reason: 'error.secrets.invalidKey' });
    expect(await make(() => { throw new TypeError('offline'); }, { maxAttempts: 1 }).provider.testKey()).toEqual({ ok: false, reason: 'error.secrets.testFailed' });
    expect(await make(() => apiError(429, 'rate_limit_error', 'x'), { maxAttempts: 1 }).provider.testKey()).toEqual({ ok: true });
  });
});

describe('withRetry & parseRetryAfter', () => {
  it('error non-AIError tidak diulang', async () => {
    const fn = vi.fn(async () => { throw new Error('bug'); });
    await expect(withRetry(fn, { sleep: async () => undefined })).rejects.toThrow('bug');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ 'retry-after': '3' }, 3000], [{ 'retry-after-ms': '1500' }, 1500], [{ 'retry-after': '0' }, 0],
    [{ 'retry-after': 'bukan angka' }, undefined], [{ 'retry-after': '-5' }, undefined], [{}, undefined],
    [{ 'retry-after': 'Wed, 22 Nov 2026 10:00:10 GMT' }, 10_000],
  ])('parseRetryAfter %j → %s', (h, expected) => {
    const headers = new Headers(h);
    expect(parseRetryAfter(headers, () => Date.parse('Wed, 22 Nov 2026 10:00:00 GMT'))).toBe(expected);
    expect(parseRetryAfter(undefined)).toBeUndefined();
  });

  it('mapAnthropicError meneruskan AIError apa adanya dan menamai error asing UNKNOWN', () => {
    const e = new AIError('REFUSAL', 'x');
    expect(mapAnthropicError(e)).toBe(e);
    expect(mapAnthropicError(new RangeError('x'))).toMatchObject({ code: 'UNKNOWN', retryable: false });
    expect(mapAnthropicError('string')).toMatchObject({ code: 'UNKNOWN' });
  });
});
