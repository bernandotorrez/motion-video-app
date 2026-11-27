import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from '@gerak/ipc-contract';
import { createMcpServer } from './server';
import type { McpServices, McpTool } from './types';

const services = {} as McpServices;
let sawAbort = false;

const tools: McpTool<z.ZodType>[] = [
  { name: 'echo', description: 'Mengulang teks', input: z.object({ text: z.string().min(1) }), run: async (i) => ({ content: [{ type: 'text', text: `halo ${(i as { text: string }).text}` }] }) },
  { name: 'boom', description: 'Selalu gagal', input: z.object({}), run: async () => { throw new Error('rahasia /Users/aku/berkas.txt'); } },
  { name: 'app_error', description: 'Galat aplikasi', input: z.object({}), run: async () => { throw new AppError('NOT_FOUND', 'error.project.notFound'); } },
  { name: 'progress', description: 'Mengirim progres', input: z.object({}), run: async (_i, ctx) => { ctx.progress(50, 'setengah'); return { content: [{ type: 'text', text: 'selesai' }] }; } },
  { name: 'wait_abort', description: 'Menunggu dibatalkan', input: z.object({}), run: async (_i, ctx) => { await new Promise<void>((r) => ctx.signal.addEventListener('abort', () => r(), { once: true })); sawAbort = true; return { content: [{ type: 'text', text: 'dibatalkan' }], isError: true }; } },
] as McpTool<z.ZodType>[];

async function connect() {
  const server = createMcpServer(tools, services);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'uji', version: '0.0.0' });
  await Promise.all([server.connect(a), client.connect(b)]);
  return { client, server };
}
const textOf = (r: unknown) => (((r as { content?: { type: string; text: string }[] }).content ?? [])[0]?.text ?? '');

describe('createMcpServer', () => {
  it('tools/list mencerminkan alat: nama, deskripsi, dan skema JSON dari Zod', async () => {
    const { client } = await connect();
    const list = (await client.listTools()).tools;
    expect(list.map((t) => t.name)).toEqual(['echo', 'boom', 'app_error', 'progress', 'wait_abort']);
    const echo = list[0]!;
    expect(echo.description).toBe('Mengulang teks');
    expect(echo.inputSchema).toMatchObject({ type: 'object', properties: { text: { type: 'string' } }, required: ['text'] });
  });

  it('memanggil alat dengan masukan sah', async () => {
    const { client } = await connect();
    expect(textOf(await client.callTool({ name: 'echo', arguments: { text: 'dunia' } }))).toBe('halo dunia');
  });

  it('masukan salah → respons isError berisi pesan validasi (server tidak melempar)', async () => {
    const { client } = await connect();
    const r = await client.callTool({ name: 'echo', arguments: {} });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toMatch(/text/);
  });

  it('alat yang melempar → isError dengan pesan umum, tanpa isi galat asli atau jejak tumpukan', async () => {
    const { client } = await connect();
    const r = await client.callTool({ name: 'boom', arguments: {} });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('galat internal');
    expect(textOf(r)).not.toContain('/Users');
    expect(textOf(r)).not.toMatch(/\n\s+at /);
  });

  it('AppError → isError memuat kode dan kunci pesan', async () => {
    const { client } = await connect();
    const text = textOf(await client.callTool({ name: 'app_error', arguments: {} }));
    expect(text).toContain('NOT_FOUND');
    expect(text).toContain('error.project.notFound');
  });

  it('alat tidak dikenal → isError menyebut nama', async () => {
    const { client } = await connect();
    const r = await client.callTool({ name: 'tidak_ada', arguments: {} });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('tidak_ada');
  });

  it('ctx.progress mengirim notifications/progress bila klien memberi progressToken', async () => {
    const { client } = await connect();
    const seen: { progress: number; message?: string }[] = [];
    await client.callTool({ name: 'progress', arguments: {} }, undefined, { onprogress: (p) => seen.push({ progress: p.progress, ...(p.message ? { message: p.message } : {}) }) });
    expect(seen).toContainEqual({ progress: 50, message: 'setengah' });
  });

  it('pembatalan oleh klien menggugurkan ctx.signal', async () => {
    const { client } = await connect();
    sawAbort = false;
    const ac = new AbortController();
    const call = client.callTool({ name: 'wait_abort', arguments: {} }, undefined, { signal: ac.signal }).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 50));
    ac.abort();
    await call;
    await new Promise((r) => setTimeout(r, 50));
    expect(sawAbort).toBe(true);
  });
});
