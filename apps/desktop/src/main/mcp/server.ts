import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { AppError } from '@gerak/ipc-contract';
import type { McpServices, McpTool, McpToolContext } from './types';

const GENERIC_FAILURE = 'Alat gagal karena galat internal. Coba lagi; bila berulang, periksa log aplikasi (mcp.log).';
const error = (text: string): CallToolResult => ({ isError: true, content: [{ type: 'text', text }] });

const issuesText = (e: z.ZodError) => e.issues.map((i) => `- ${i.path.length > 0 ? i.path.join('.') : '(masukan)'}: ${i.message}`).join('\n');

export interface McpServerOptions {
  log?: { error(...a: unknown[]): void };
  version?: string;
}

/**
 * Server MCP tingkat rendah: kita sendiri yang memvalidasi masukan dengan Zod supaya kegagalan menjadi hasil `isError`
 * yang ramah-LLM (bukan galat protokol), dan skema JSON yang diiklankan berasal dari skema Zod yang sama.
 */
export function createMcpServer(tools: readonly McpTool[], services: McpServices, options: McpServerOptions = {}): Server {
  const byName = new Map(tools.map((t) => [t.name, t]));
  const server = new Server({ name: 'gerak-studio', version: options.version ?? '0.0.0' }, { capabilities: { tools: {} } });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map((t) => {
      const { $schema: _schema, ...inputSchema } = z.toJSONSchema(t.input) as Record<string, unknown>;
      void _schema;
      return { name: t.name, description: t.description, inputSchema: { type: 'object' as const, ...inputSchema } };
    }),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request, extra): Promise<CallToolResult> => {
    const name = request.params.name;
    const tool = byName.get(name);
    if (!tool) return error(`Alat tidak dikenal: ${name}`);
    const parsed = tool.input.safeParse(request.params.arguments ?? {});
    if (!parsed.success) return error(`Masukan tidak valid untuk ${name}:\n${issuesText(parsed.error)}`);
    const token = request.params._meta?.progressToken;
    const ctx: McpToolContext = {
      services,
      signal: extra.signal,
      progress(pct, message) {
        if (token === undefined) return;
        void extra
          .sendNotification({ method: 'notifications/progress', params: { progressToken: token, progress: pct, total: 100, ...(message ? { message } : {}) } })
          .catch(() => undefined);
      },
    };
    try {
      return (await tool.run(parsed.data, ctx)) as CallToolResult;
    } catch (e) {
      if (e instanceof AppError) return error(`${e.code}: ${e.userMessage}`);
      options.log?.error(`[mcp] alat ${name} gagal`, e instanceof Error ? e.message : String(e));
      return error(GENERIC_FAILURE);
    }
  });

  return server;
}
