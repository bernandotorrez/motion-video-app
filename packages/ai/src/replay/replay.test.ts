import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AnthropicProvider } from '../providers/anthropic';
import {
  createAIFetch, normalizeUrl, ReplayError, requestHash, resolveAIMode, stableStringify, variantFromAuthorization, type Fixture,
} from './replay';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gerak-replay-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const sseBody = (text: string) => {
  const ev = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  return [
    ev('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 3, output_tokens: 1 } } }),
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
    ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text } }),
    ev('content_block_stop', { index: 0 }),
    ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 4 } }),
    ev('message_stop', {}),
  ].join('');
};
const sseResponse = (text: string) => new Response(sseBody(text), { status: 200, headers: { 'content-type': 'text/event-stream', 'x-rahasia': 'jangan-disimpan' } });
const failingFetch = vi.fn(async () => { throw new Error('jaringan TIDAK boleh dipanggil saat replay'); }) as unknown as typeof fetch;

describe('resolveAIMode', () => {
  it('live secara default; record/replay dari env; keduanya bersamaan ditolak', () => {
    expect(resolveAIMode({})).toBe('live');
    expect(resolveAIMode({ AI_RECORD: '1' })).toBe('record');
    expect(resolveAIMode({ AI_REPLAY: '1' })).toBe('replay');
    expect(resolveAIMode({ AI_REPLAY: 'true' })).toBe('replay');
    expect(resolveAIMode({ AI_REPLAY: '0' })).toBe('live');
    expect(() => resolveAIMode({ AI_RECORD: '1', AI_REPLAY: '1' })).toThrow(ReplayError);
  });
});

describe('hash permintaan', () => {
  it('urutan kunci objek dan parameter query tidak memengaruhi hash; host diabaikan', () => {
    const a = requestHash('POST', 'https://api.anthropic.com/v1/messages?b=2&a=1', { model: 'm', x: { q: 1, p: 2 } });
    const b = requestHash('post', 'https://proxy.example/v1/messages?a=1&b=2', { x: { p: 2, q: 1 }, model: 'm' });
    expect(a).toBe(b);
  });

  it('prompt, model, metode, path, dan varian berbeda → hash berbeda', () => {
    const base = requestHash('POST', 'https://h/v1/messages', { model: 'm', messages: [{ role: 'user', content: 'a' }] });
    expect(requestHash('POST', 'https://h/v1/messages', { model: 'm', messages: [{ role: 'user', content: 'b' }] })).not.toBe(base);
    expect(requestHash('POST', 'https://h/v1/messages', { model: 'm2', messages: [{ role: 'user', content: 'a' }] })).not.toBe(base);
    expect(requestHash('GET', 'https://h/v1/messages', { model: 'm', messages: [{ role: 'user', content: 'a' }] })).not.toBe(base);
    expect(requestHash('POST', 'https://h/v1/other', { model: 'm', messages: [{ role: 'user', content: 'a' }] })).not.toBe(base);
    expect(requestHash('POST', 'https://h/v1/messages', { model: 'm', messages: [{ role: 'user', content: 'a' }] }, 'invalid')).not.toBe(base);
  });

  it('stableStringify: kunci terurut, undefined dibuang, array mempertahankan urutan', () => {
    expect(stableStringify({ b: 1, a: undefined, c: [3, { z: 1, y: 2 }] })).toBe('{"b":1,"c":[3,{"y":2,"z":1}]}');
    expect(normalizeUrl('https://x/v1/models?limit=1&after_id=b')).toBe('/v1/models?after_id=b&limit=1');
  });

  it('variantFromAuthorization membaca varian dari key uji, selain itu default', () => {
    expect(variantFromAuthorization('Bearer replay-invalid-0123456789')).toBe('invalid');
    expect(variantFromAuthorization('Bearer replay-VALID-xyz')).toBe('default'); // 'valid' ≡ default
    expect(variantFromAuthorization('Bearer sk-ant-api03-abc')).toBe('default');
    expect(variantFromAuthorization(null)).toBe('default');
  });
});

describe('rekam → putar ulang', () => {
  const schema = z.object({ a: z.number() });
  const request = { model: 'claude-sonnet-5-5', maxTokens: 100, schema, schemaName: 'T', messages: [{ role: 'user' as const, content: 'halo' }] };

  it('merekam respons SSE dari API sungguhan, lalu memutarnya ulang TANPA jaringan dengan hasil identik', async () => {
    const real = vi.fn(async () => sseResponse('{"a":7}')) as unknown as typeof fetch;
    const recorder = new AnthropicProvider({ apiKey: 'sk-ant-api03-KUNCI-ASLI-1234567890', fetch: createAIFetch({ mode: 'record', dir, baseFetch: real, stage: 'plan', now: () => new Date('2026-11-22T10:00:00Z') }) });
    const recorded = await recorder.structured(request);
    expect(real).toHaveBeenCalledTimes(1);

    const files = await readdir(join(dir, 'anthropic', 'plan'));
    expect(files).toHaveLength(1);
    const fixture = JSON.parse(await readFile(join(dir, 'anthropic', 'plan', files[0]!), 'utf8')) as Fixture;
    expect(fixture).toMatchObject({ version: 1, provider: 'anthropic', stage: 'plan', variant: 'default', recordedAt: '2026-11-22T10:00:00.000Z', request: { method: 'POST', path: '/v1/messages' }, response: { status: 200 } });

    const player = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: createAIFetch({ mode: 'replay', dir, baseFetch: failingFetch, stage: 'plan' }) });
    const played = await player.structured(request);
    expect(played).toEqual(recorded);
    expect(failingFetch).not.toHaveBeenCalled();
  });

  it('fixture TIDAK memuat key, header permintaan, maupun header respons yang tidak ada di daftar aman', async () => {
    const key = 'sk-ant-api03-KUNCI-ASLI-1234567890';
    const p = new AnthropicProvider({ apiKey: key, fetch: createAIFetch({ mode: 'record', dir, baseFetch: (async () => sseResponse('{"a":1}')) as unknown as typeof fetch }) });
    await p.structured(request);
    const [file] = await readdir(join(dir, 'anthropic', '_'));
    const text = await readFile(join(dir, 'anthropic', '_', file!), 'utf8');
    for (const forbidden of [key, 'KUNCI-ASLI', 'Bearer', 'authorization', 'x-rahasia', 'jangan-disimpan']) expect(text).not.toContain(forbidden);
    expect(Object.keys((JSON.parse(text) as Fixture).response.headers)).toEqual(['content-type']);
  });

  it('merekam respons error (401) dan memutarnya sebagai error yang sama', async () => {
    const real = (async () => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid' } }), { status: 401, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
    await new AnthropicProvider({ apiKey: 'replay-invalid-1234567890', fetch: createAIFetch({ mode: 'record', dir, baseFetch: real }) }).testKey();
    const key = new AnthropicProvider({ apiKey: 'replay-invalid-0987654321', fetch: createAIFetch({ mode: 'replay', dir, baseFetch: failingFetch }) });
    expect(await key.testKey()).toEqual({ ok: false, reason: 'error.secrets.invalidKey' });
  });

  it('varian dari key uji: permintaan identik, respons berbeda (valid vs invalid)', async () => {
    const respond = (status: number) => (async () => new Response(status === 200 ? JSON.stringify({ data: [], has_more: false, first_id: null, last_id: null }) : JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'x' } }), { status, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
    await new AnthropicProvider({ apiKey: 'replay-valid-0123456789', fetch: createAIFetch({ mode: 'record', dir, baseFetch: respond(200) }) }).testKey();
    await new AnthropicProvider({ apiKey: 'replay-invalid-0123456789', fetch: createAIFetch({ mode: 'record', dir, baseFetch: respond(401) }) }).testKey();
    const mk = (apiKey: string) => new AnthropicProvider({ apiKey, fetch: createAIFetch({ mode: 'replay', dir, baseFetch: failingFetch }) });
    expect(await mk('replay-valid-0123456789').testKey()).toEqual({ ok: true });
    expect(await mk('replay-invalid-0123456789').testKey()).toEqual({ ok: false, reason: 'error.secrets.invalidKey' });
  });

  it('replay tanpa fixture → ReplayError MISSING_FIXTURE yang menyebut AI_RECORD=1, dan tidak memanggil jaringan', async () => {
    const f = createAIFetch({ mode: 'replay', dir, baseFetch: failingFetch });
    const err = await f('https://api.anthropic.com/v1/messages', { method: 'POST', body: JSON.stringify({ x: 1 }) }).then(() => undefined, (e: unknown) => e as ReplayError);
    expect(err).toBeInstanceOf(ReplayError);
    expect(err).toMatchObject({ replayCode: 'MISSING_FIXTURE', retryable: false });
    expect(err?.message).toContain('AI_RECORD=1');
    expect(failingFetch).not.toHaveBeenCalled();
  });

  it('prompt yang berubah satu karakter memaksa rekaman ulang (hash berbeda)', async () => {
    const real = (async () => sseResponse('{"a":1}')) as unknown as typeof fetch;
    await new AnthropicProvider({ apiKey: 'sk-ant-api03-KUNCI-1234567890', fetch: createAIFetch({ mode: 'record', dir, baseFetch: real }) }).structured(request);
    const player = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: createAIFetch({ mode: 'replay', dir, baseFetch: failingFetch }) });
    // ReplayError diteruskan utuh oleh adapter (bukan disamarkan sebagai error jaringan) dan tidak di-retry.
    await expect(player.structured({ ...request, messages: [{ role: 'user', content: 'halo!' }] })).rejects.toMatchObject({ name: 'ReplayError', replayCode: 'MISSING_FIXTURE' });
  });

  it('rekey: system prompt berubah, pesan sama → respons lama dipakai ulang di kunci baru, tanpa jaringan; pesan berbeda tetap MISSING', async () => {
    const real = (async () => sseResponse('{"a":5}')) as unknown as typeof fetch;
    await new AnthropicProvider({ apiKey: 'sk-ant-api03-KUNCI-1234567890', fetch: createAIFetch({ mode: 'record', dir, baseFetch: real, stage: 'animate' }) }).structured({ ...request, system: [{ text: 'aturan lama' }] });
    const rekeyer = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: createAIFetch({ mode: 'replay', rekey: true, dir, baseFetch: failingFetch, stage: 'animate' }) });
    expect((await rekeyer.structured({ ...request, system: [{ text: 'aturan BARU' }] })).data).toEqual({ a: 5 });
    expect(await readdir(join(dir, 'anthropic', 'animate'))).toHaveLength(2);
    // Setelah rekey, replay biasa menemukan fixture baru.
    const player = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: createAIFetch({ mode: 'replay', dir, baseFetch: failingFetch, stage: 'animate' }) });
    expect((await player.structured({ ...request, system: [{ text: 'aturan BARU' }] })).data).toEqual({ a: 5 });
    // Skema keluaran yang bertambah (aditif) juga boleh berbeda.
    const wider = { ...request, schema: z.object({ a: z.number(), b: z.string().optional() }), system: [{ text: 'aturan BARU' }] };
    expect((await rekeyer.structured(wider)).data).toEqual({ a: 5 });
    await expect(rekeyer.structured({ ...request, system: [{ text: 'aturan BARU' }], messages: [{ role: 'user', content: 'lain' }] })).rejects.toMatchObject({ replayCode: 'MISSING_FIXTURE' });
    expect(failingFetch).not.toHaveBeenCalled();
  });

  it('rekaman ditolak (SECRET_IN_FIXTURE) bila isi respons mirip API key', async () => {
    const leaky = (async () => new Response(JSON.stringify({ oops: 'sk-ant-api03-BOCOR-1234567890' }), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
    const f = createAIFetch({ mode: 'record', dir, baseFetch: leaky });
    await expect(f('https://api.anthropic.com/v1/models')).rejects.toMatchObject({ replayCode: 'SECRET_IN_FIXTURE' });
    expect(await readdir(dir)).toEqual([]);
  });

  it('mode live meneruskan ke fetch asli tanpa menyentuh disk', async () => {
    const real = vi.fn(async () => new Response('ok')) as unknown as typeof fetch;
    const f = createAIFetch({ mode: 'live', dir, baseFetch: real });
    expect(await (await f('https://api.anthropic.com/v1/models')).text()).toBe('ok');
    expect(await readdir(dir)).toEqual([]);
  });

  it('aliran SSE diputar per peristiwa (bukan satu gumpalan), dan fixture rusak dilaporkan jelas', async () => {
    const real = (async () => sseResponse('{"a":1}')) as unknown as typeof fetch;
    const rec = createAIFetch({ mode: 'record', dir, baseFetch: real });
    await (await rec('https://api.anthropic.com/v1/messages', { method: 'POST', body: '{"k":1}' })).text();
    const play = createAIFetch({ mode: 'replay', dir, baseFetch: failingFetch });
    const res = await play('https://api.anthropic.com/v1/messages', { method: 'POST', body: '{"k":1}' });
    const reader = res.body!.getReader();
    const chunks: string[] = [];
    for (let r = await reader.read(); !r.done; r = await reader.read()) chunks.push(new TextDecoder().decode(r.value));
    expect(chunks.length).toBe(6);
    expect(chunks[0]).toContain('message_start');
    expect(chunks.every((c) => c.endsWith('\n\n'))).toBe(true);

    const [file] = await readdir(join(dir, 'anthropic', '_'));
    const { writeFile } = await import('node:fs/promises');
    await writeFile(join(dir, 'anthropic', '_', file!), '{ rusak');
    await expect(play('https://api.anthropic.com/v1/messages', { method: 'POST', body: '{"k":1}' })).rejects.toMatchObject({ replayCode: 'BAD_FIXTURE' });
  });
});
