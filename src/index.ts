#!/usr/bin/env node
// Entry point: reads the settings, chooses stdio or HTTP and starts.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadStores } from './config.js';
import { startHttpServer, type HttpOptions } from './http.js';
import { createServer } from './tools.js';

/**
 * HTTP mode is chosen with --http [port] or the PORT environment variable; stdio otherwise.
 * HOST (default 127.0.0.1) and MCP_PATH (default /mcp) adjust where it listens.
 */
function httpOptions(argv: string[], env = process.env): HttpOptions | null {
  const flag = argv.indexOf('--http');
  const portText = flag >= 0 && /^\d+$/.test(argv[flag + 1] ?? '') ? argv[flag + 1] : env.PORT;
  if (flag < 0 && !env.PORT) return null;
  const port = Number(portText ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid port: ${portText}`);
  const path = env.MCP_PATH?.trim() || '/mcp';
  return { port, host: env.HOST?.trim() || '127.0.0.1', path: path.startsWith('/') ? path : `/${path}` };
}

async function main() {
  const { stores, source } = await loadStores();
  console.error(`[matpriskollen] ${stores.length} store(s) from ${source}`);
  const http = httpOptions(process.argv.slice(2));
  if (http) startHttpServer(() => createServer(stores), http);
  else await createServer(stores).connect(new StdioServerTransport());
}

main().catch(error => {
  console.error('[matpriskollen] Fatal error:', error);
  process.exit(1);
});
