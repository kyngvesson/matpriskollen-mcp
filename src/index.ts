#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool
} from '@modelcontextprotocol/sdk/types.js';
import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { Store, Offer, GetOffersParams } from './types.js';
import { scrapeOffers, findStores } from './scraper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load configuration
let stores: Store[] = [];

async function loadStores(): Promise<void> {
  try {
    const configPath = join(__dirname, '..', 'config.json');
    const configData = await readFile(configPath, 'utf-8');
    stores = JSON.parse(configData);
    console.error(`[Config] Loaded ${stores.length} stores from config`);
  } catch (error) {
    console.error('[Config] Error loading stores:', error);
    stores = [];
  }
}

// Define MCP tools
const tools: Tool[] = [
  {
    name: 'get_offers',
    description: 'Fetch current special offers from the configured grocery stores (matpriskollen.se). Optionally filter by store, category or a search term. Returns product, sale price, comparison price, regular price, conditions (e.g. membership required) and validity dates, grouped by category.',
    inputSchema: {
      type: 'object',
      properties: {
        stores: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional: store names (case-insensitive substring, e.g. ["Lidl"]) or storeKeys to include'
        },
        categories: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional: category names, e.g. ["Kött", "Grönsaker"] (see get_categories)'
        },
        search: {
          type: 'string',
          description: 'Optional: case-insensitive text to match in product name, brand or subcategory, e.g. "kyckling"'
        }
      }
    }
  },
  {
    name: 'list_stores',
    description: 'List the configured grocery stores with their names and storeKeys.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'get_categories',
    description: 'List the categories present in the current offers of the configured stores, with offer counts.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'find_stores',
    description: 'Find grocery stores near a coordinate on matpriskollen.se, returning their names, storeKeys, distance (km) and offer counts. Useful for adding stores to config.json.',
    inputSchema: {
      type: 'object',
      properties: {
        lat: { type: 'number', description: 'Latitude, e.g. 59.3143' },
        lon: { type: 'number', description: 'Longitude, e.g. 18.0735' },
        limit: { type: 'number', description: 'Max number of stores (default 20)' }
      },
      required: ['lat', 'lon']
    }
  }
];

function filterOffers(offers: Offer[], params: GetOffersParams): Offer[] {
  let filtered = offers;

  if (params.stores && params.stores.length > 0) {
    const wanted = params.stores.map(s => s.toLowerCase());
    filtered = filtered.filter(o =>
      wanted.some(w => o.storeKey.toLowerCase() === w || o.storeName.toLowerCase().includes(w))
    );
  }

  if (params.categories && params.categories.length > 0) {
    const wanted = params.categories.map(c => c.toLowerCase());
    filtered = filtered.filter(o => wanted.includes(o.category.toLowerCase()));
  }

  if (params.search) {
    const q = params.search.toLowerCase();
    filtered = filtered.filter(o =>
      [o.productName, o.brand, o.subCategory].some(f => f && f.toLowerCase().includes(q))
    );
  }

  return filtered;
}

function formatOffer(o: Offer): string {
  const name = [o.brand, o.productName].filter(Boolean).join(' ') + (o.volume ? ` (${o.volume})` : '');
  const parts = [`${o.priceText}`];
  if (o.comparisonPrice) parts.push(`jmf ${o.comparisonPrice}`);
  if (o.regularPrice) parts.push(`ord. ${o.regularPrice}`);
  if (o.discountPercent) parts.push(`-${o.discountPercent}%`);
  let line = `- **${name}** at ${o.storeName}: ${parts.join(', ')}`;
  const extras: string[] = [];
  if (o.condition) extras.push(o.condition);
  else if (o.requiresMembership) extras.push('Requires membership card');
  if (o.validFrom || o.validTo) extras.push(`valid ${o.validFrom}–${o.validTo}`);
  if (o.origin) extras.push(`origin: ${o.origin}`);
  if (extras.length) line += `\n  - ${extras.join(' · ')}`;
  return line;
}

function formatOffers(offers: Offer[]): string {
  if (offers.length === 0) return 'No offers found matching the criteria.';

  const byCategory = new Map<string, Offer[]>();
  for (const offer of offers) {
    if (!byCategory.has(offer.category)) byCategory.set(offer.category, []);
    byCategory.get(offer.category)!.push(offer);
  }

  let output = `Found ${offers.length} offers across ${byCategory.size} categories:\n\n`;
  for (const category of [...byCategory.keys()].sort((a, b) => a.localeCompare(b, 'sv'))) {
    const list = byCategory.get(category)!;
    output += `## ${category} (${list.length} offers)\n\n`;
    output += list.map(formatOffer).join('\n') + '\n\n';
  }
  return output;
}

// Initialize and run server
async function main() {
  await loadStores();

  const server = new Server(
    {
      name: 'matpriskollen-mcp',
      version: '2.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // List tools handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools };
  });

  // Call tool handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      switch (name) {
        case 'list_stores': {
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(stores, null, 2)
              }
            ]
          };
        }

        case 'get_categories': {
          const { categories } = await scrapeOffers(stores);
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(categories, null, 2)
              }
            ]
          };
        }

        case 'get_offers': {
          const params = (args || {}) as GetOffersParams;
          const { offers } = await scrapeOffers(stores);
          const filtered = filterOffers(offers, params);
          
          return {
            content: [
              {
                type: 'text',
                text: formatOffers(filtered)
              }
            ]
          };
        }

        case 'find_stores': {
          const { lat, lon, limit } = (args || {}) as { lat: number; lon: number; limit?: number };
          if (typeof lat !== 'number' || typeof lon !== 'number') throw new Error('lat and lon are required numbers');
          const found = await findStores(lat, lon, limit ?? 20);
          const text = found
            .map(s => `- ${s.name} (${s.chainName}) — storeKey: ${s.key}, ${s.dist} km, ${s.offerCount} offers`)
            .join('\n');
          return { content: [{ type: 'text', text: text || 'No stores found.' }] };
        }

        default:
          throw new Error(`Unknown tool: ${name}`);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${errorMessage}`
          }
        ],
        isError: true
      };
    }
  });

  // Start server
  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  console.error('[Server] Matpriskollen MCP server started');
}

main().catch((error) => {
  console.error('[Server] Fatal error:', error);
  process.exit(1);
});
