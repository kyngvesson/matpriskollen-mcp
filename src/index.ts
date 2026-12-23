#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { findStores, geocodePostalCode, getOffers, resolveStoreName } from './api.js';
import { loadStores } from './config.js';
import { startHttpServer, type HttpOptions } from './http.js';
import { filterOffers, formatNearbyStores, formatOffers } from './offers.js';
import type { Store } from './types.js';

import { VERSION } from './version.js';

const NO_STORES =
  'No stores are configured. Use find_stores to look up storeKeys near you, then set them in ' +
  'MATPRISKOLLEN_STORES (comma-separated) or in config.json. See the README.';

function text(value: string, isError = false) {
  return { content: [{ type: 'text' as const, text: value }], ...(isError ? { isError } : {}) };
}

/** Puts a note first when some stores are old or missing, so the answer isn't taken as complete. */
function withProblems(value: string, problems: string[]) {
  return problems.length ? `Note:\n${problems.map(p => `- ${p}`).join('\n')}\n\n${value}` : value;
}

/** Wraps a tool handler so failures come back as tool errors instead of crashing the call. */
function safe<A>(handler: (args: A) => Promise<ReturnType<typeof text>>) {
  return async (args: A) => {
    try {
      return await handler(args);
    } catch (error) {
      return text(`Error: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  };
}

function createServer(stores: Store[]): McpServer {
  const server = new McpServer({ name: 'matpriskollen-mcp', version: VERSION });

  server.registerTool(
    'get_offers',
    {
      title: 'Get grocery offers',
      description:
        'Current special offers (extrapriser) from the configured Swedish grocery stores, via matpriskollen.se. ' +
        'Returns product, sale price, comparison price, regular price, discount, conditions (such as a required ' +
        'membership card) and validity dates, grouped by category. All filters are optional.',
      inputSchema: {
        stores: z
          .array(z.string())
          .optional()
          .describe('Store names (case-insensitive substring, e.g. ["Lidl"]) or storeKeys to include'),
        categories: z
          .array(z.string())
          .optional()
          .describe('Main category names, e.g. ["Kött", "Grönsaker"] (see get_categories)'),
        search: z
          .string()
          .optional()
          .describe('Text to match in product name, brand or subcategory, e.g. "kyckling"')
      },
      annotations: { readOnlyHint: true, openWorldHint: true }
    },
    safe(async args => {
      if (stores.length === 0) return text(NO_STORES, true);
      const { offers, problems } = await getOffers(stores);
      return text(withProblems(formatOffers(filterOffers(offers, args)), problems));
    })
  );

  server.registerTool(
    'list_stores',
    {
      title: 'List configured stores',
      description: 'The grocery stores this server is configured to read offers from, with their storeKeys.',
      annotations: { readOnlyHint: true, openWorldHint: true }
    },
    safe(async () => {
      if (stores.length === 0) return text(NO_STORES);
      await Promise.all(stores.map(s => resolveStoreName(s).catch(() => undefined)));
      return text(stores.map(s => `- ${s.name ?? '(unknown name)'}: storeKey ${s.storeKey}`).join('\n'));
    })
  );

  server.registerTool(
    'get_categories',
    {
      title: 'List offer categories',
      description: 'Categories present in the current offers of the configured stores, with offer counts.',
      annotations: { readOnlyHint: true, openWorldHint: true }
    },
    safe(async () => {
      if (stores.length === 0) return text(NO_STORES, true);
      const { categories, problems } = await getOffers(stores);
      const list = categories.map(c => `- ${c.name} (${c.offerCount})`).join('\n') || 'No offers right now.';
      return text(withProblems(list, problems));
    })
  );

  server.registerTool(
    'find_stores',
    {
      title: 'Find stores nearby',
      description:
        'Find grocery stores on matpriskollen.se near a Swedish postcode or a coordinate, nearest first, ' +
        'with storeKeys, distance in km and offer counts. Use it to choose stores for the configuration.',
      inputSchema: {
        postalCode: z.string().optional().describe('Swedish postcode, e.g. "116 46"'),
        lat: z.number().optional().describe('Latitude, e.g. 59.3143 (with lon, instead of postalCode)'),
        lon: z.number().optional().describe('Longitude, e.g. 18.0735'),
        limit: z.number().int().min(1).max(100).optional().describe('Maximum number of stores (default 20)')
      },
      annotations: { readOnlyHint: true, openWorldHint: true }
    },
    safe(async ({ postalCode, lat, lon, limit }) => {
      let point: { lat: number; lon: number };
      if (postalCode) point = await geocodePostalCode(postalCode);
      else if (lat !== undefined && lon !== undefined) point = { lat, lon };
      else return text('Give either postalCode, or both lat and lon.', true);
      return text(formatNearbyStores(await findStores(point.lat, point.lon, limit ?? 20)));
    })
  );

  return server;
}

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
