import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { app } from 'electron';
import { logger } from '../logging/logger';
import { installAssetProtocol } from '../protocol/assetProtocol';
import { installSandboxProtocol } from '../protocol/sandboxProtocol';
import { createMcpServer } from './server';
import { createMcpServices } from './services';
import { registerTools } from './tools';

/**
 * Titik masuk mode `--mcp` (spec saluran Claude Code §5.1): tanpa jendela, tanpa kunci instance, MCP lewat stdio.
 * Berhenti saat stdin tertutup atau ada sinyal berhenti, setelah membatalkan render yang berjalan.
 */
export async function startMcp(): Promise<void> {
  if (process.platform === 'darwin') app.dock?.hide();
  // Pendengar ini mencegah Electron keluar otomatis karena tak ada jendela.
  app.on('window-all-closed', () => undefined);
  await app.whenReady();
  installAssetProtocol();
  installSandboxProtocol();

  const services = await createMcpServices();
  const server = createMcpServer(registerTools(), services, { log: logger, version: app.getVersion() });
  let closing = false;
  const stop = () => {
    if (closing) return;
    closing = true;
    void services.shutdown().finally(() => app.quit());
  };
  server.onclose = stop;
  await server.connect(new StdioServerTransport());
  process.stdin.on('end', stop);
  process.stdin.on('close', stop);
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  logger.info('[mcp] siap', { alat: registerTools().length });
}
