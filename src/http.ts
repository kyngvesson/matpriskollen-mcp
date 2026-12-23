// Streamable HTTP mode, for MCP clients that connect over the network (such as claude.ai custom connectors).
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

export interface HttpOptions {
  port: number;
  host: string;
  /** Path the MCP endpoint is served at, e.g. "/mcp". */
  path: string;
}

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers }).end(JSON.stringify(body));
}

const methodNotAllowed = {
  jsonrpc: '2.0',
  error: { code: -32000, message: 'Method not allowed: this server is stateless, use POST.' },
  id: null
};

/**
 * Serves MCP over Streamable HTTP in stateless mode: every POST gets a fresh McpServer and
 * transport. The tools are read-only and the offer cache is shared, so no sessions are needed.
 */
export function startHttpServer(makeServer: () => McpServer, options: HttpOptions) {
  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    // The URL constructor throws on request targets such as "//", which anyone can send.
    const path = URL.parse(req.url ?? '/', 'http://localhost')?.pathname;
    if (path === undefined) return sendJson(res, 400, { error: 'Bad request' });

    if (path === '/health') return sendJson(res, 200, { status: 'ok' });
    if (path !== options.path) return sendJson(res, 404, { error: 'Not found' });
    if (req.method !== 'POST') return sendJson(res, 405, methodNotAllowed, { Allow: 'POST' });

    const server = makeServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch (error) {
      console.error('[matpriskollen] HTTP request failed:', error);
      if (!res.headersSent) {
        sendJson(res, 500, { jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
      }
    }
  });

  httpServer.listen(options.port, options.host, () => {
    console.error(`[matpriskollen] Listening on http://${options.host}:${options.port}${options.path}`);
  });

  const shutdown = () => httpServer.close(() => process.exit(0));
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
  return httpServer;
}
