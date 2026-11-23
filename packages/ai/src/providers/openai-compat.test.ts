import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AIError } from './errors';
import { OpenAICompatProvider } from './openai-compat';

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

const Schema = z.object({ ok: z.boolean() });

describe('OpenAICompatProvider (T-177)', () => {
  it('menolak skema tidak aman (http selain localhost, file:, kredensial URL)', () => {
    expect(() => new OpenAICompatProvider({ apiKey: 'k', baseUrl: 'http://remote.example/v1' })).toThrow(AIError);
    expect(() => new OpenAICompatProvider({ apiKey: 'k', baseUrl: 'file:///etc/passwd' })).toThrow(AIError);
    expect(() => new OpenAICompatProvider({ apiKey: 'k', baseUrl: 'https://user:pass@openrouter.ai/api/v1' })).toThrow(AIError);
    expect(() => new OpenAICompatProvider({ apiKey: '', baseUrl: 'http://localhost:11434/v1' })).not.toThrow();
    expect(() => new OpenAICompatProvider({ apiKey: '', baseUrl: 'http://127.0.0.1:1234/v1' })).not.toThrow();
  });

  it('hanya meneruskan allowlist extraHeaders (HTTP-Referer, X-Title), tidak mengirim param Claude, dan redirect manual', async () => {
    const m = mockFetch(() => json(200, { choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5 } }));
    const p = new OpenAICompatProvider({
      apiKey: 'sk-or-secret-123456',
      baseUrl: 'https://openrouter.ai/api/v1',
      extraHeaders: { 'HTTP-Referer': 'https://gerak.app', 'X-Title': 'Gerak Studio', Cookie: 'evil=1', 'X-Custom': 'bad' },
      fetch: m.fetch,
    });

    const res = await p.structured({
      model: 'openai/gpt-5',
      maxTokens: 300,
      effort: 'high',
      schema: Schema,
      schemaName: 'Check',
      system: [{ text: 'system rule', cacheable: true }],
      messages: [{ role: 'user', content: 'test' }],
    });

    expect(res.data).toEqual({ ok: true });
    const call = m.calls[0]!;
    expect(call.redirect).toBe('manual');
    expect(call.headers.get('authorization')).toBe('Bearer sk-or-secret-123456');
    expect(call.headers.get('http-referer')).toBe('https://gerak.app');
    expect(call.headers.get('x-title')).toBe('Gerak Studio');
    expect(call.headers.get('cookie')).toBeNull();
    expect(call.headers.get('x-custom')).toBeNull();
    for (const forbidden of ['thinking', 'effort', 'temperature', 'top_p', 'cache_control']) {
      expect(call.body).not.toHaveProperty(forbidden);
    }
  });

  it('tidak mengirim Authorization saat apiKey kosong (model lokal Ollama/LM Studio)', async () => {
    const m = mockFetch(() => json(200, { choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }] }));
    const p = new OpenAICompatProvider({ apiKey: '', baseUrl: 'http://localhost:11434/v1', fetch: m.fetch });
    await p.structured({ model: 'llama3', maxTokens: 100, schema: Schema, schemaName: 'Check', messages: [{ role: 'user', content: 'hi' }] });
    expect(m.calls[0]!.headers.get('authorization')).toBeNull();
  });

  it('degradasi berjenjang json_schema -> json_object -> prompt_only saat 400 unsupported', async () => {
    let calls = 0;
    const m = mockFetch((call) => {
      calls += 1;
      const fmt = call.body?.['response_format'] as Record<string, unknown> | undefined;
      if (fmt?.['type'] === 'json_schema') return json(400, { error: { message: 'response_format json_schema is not supported' } });
      if (fmt?.['type'] === 'json_object') return json(400, { error: { message: 'json mode unsupported' } });
      return json(200, { choices: [{ message: { content: '```json\n{"ok":true}\n```' }, finish_reason: 'stop' }] });
    });

    const p = new OpenAICompatProvider({ apiKey: 'k', baseUrl: 'https://api.example/v1', fetch: m.fetch, retry: { sleep: async () => {}, random: () => 1, baseDelayMs: 1 } });
    const res = await p.structured({ model: 'm1', maxTokens: 100, schema: Schema, schemaName: 'Check', messages: [{ role: 'user', content: 'hi' }] });
    expect(calls).toBe(3);
    expect(p.capabilities.structured).toBe('prompt_only');
    expect(res.data).toEqual({ ok: true });
  });

  it('mem-parse /models (konteks + pricing per MTok) serta streaming SSE & 3xx redirect rejection', async () => {
    const m = mockFetch((call) => {
      if (call.url.endsWith('/models')) {
        return json(200, {
          data: [{ id: 'anthropic/claude-sonnet', name: 'Claude via OR', context_length: 200000, pricing: { prompt: '0.000003', completion: '0.000015' } }],
        });
      }
      return new Response('data: {"choices":[{"delta":{"content":"halo"}}]}\n\ndata: {"choices":[{"finish_reason":"stop"}],"usage":{"prompt_tokens":5,"completion_tokens":2}}\n\ndata: [DONE]\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    });

    const p = new OpenAICompatProvider({ apiKey: 'k', baseUrl: 'https://openrouter.ai/api/v1', fetch: m.fetch });
    const models = await p.discoverModels();
    expect(models[0]).toMatchObject({ id: 'anthropic/claude-sonnet', contextTokens: 200000, pricing: { inputPerMTok: 3, outputPerMTok: 15, currency: 'USD' } });

    const chunks = [];
    for await (const c of p.stream({ model: 'anthropic/claude-sonnet', maxTokens: 100, messages: [{ role: 'user', content: 'hi' }] })) chunks.push(c);
    expect(chunks).toEqual([{ type: 'text', text: 'halo' }, { type: 'done', usage: { input: 5, output: 2 }, stopReason: 'end_turn' }]);

    const redir = mockFetch(() => new Response(null, { status: 301, headers: { location: 'https://attacker.example' } }));
    const pRedir = new OpenAICompatProvider({ apiKey: 'secret', baseUrl: 'https://api.example/v1', fetch: redir.fetch });
    await expect(pRedir.listModels()).rejects.toMatchObject({ code: 'BAD_REQUEST' } satisfies Partial<AIError>);
  });
});
