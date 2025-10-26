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
import { scrapeOffers } from './scraper.js';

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
    description: 'Fetch current special offers from configured grocery stores. Can be filtered by store names/IDs or categories. Returns product name, price, category, and store.',
    inputSchema: {
      type: 'object',
      properties: {
        storeIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional: Filter by store IDs from cookie (e.g., ["711", "3426"])'
        },
        categories: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional: Filter by category slugs (use get_categories to see available categories)'
        }
      }
    }
  },
  {
    name: 'list_stores',
    description: 'List all configured grocery stores with their names and IDs. Use this to see which stores are available.',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'get_categories',
    description: 'Get all available offer categories from the website. Categories include things like protein, vegetables, dairy, etc. Use these category names to filter offers.',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  }
];

// Filter offers based on parameters
function filterOffers(offers: Offer[], params: GetOffersParams, stores: Store[]): Offer[] {
  let filtered = offers;

  if (params.storeIds && params.storeIds.length > 0) {
    // Map store IDs to butikIds for filtering
    const butikIds = stores
      .filter(s => params.storeIds!.includes(s.storeId))
      .map(s => s.butikId);
    
    if (butikIds.length > 0) {
      filtered = filtered.filter(o => butikIds.includes(o.butikId));
    }
  }

  if (params.categories && params.categories.length > 0) {
    const categoriesLower = params.categories.map(c => c.toLowerCase());
    filtered = filtered.filter(o => 
      categoriesLower.includes(o.category.toLowerCase())
    );
  }

  return filtered;
}

// Format offers for output
function formatOffers(offers: Offer[]): string {
  if (offers.length === 0) {
    return 'No offers found matching the criteria.';
  }

  // Group by category for better readability
  const byCategory = new Map<string, Offer[]>();
  for (const offer of offers) {
    if (!byCategory.has(offer.category)) {
      byCategory.set(offer.category, []);
    }
    byCategory.get(offer.category)!.push(offer);
  }

  let output = `Found ${offers.length} offers across ${byCategory.size} categories:\n\n`;

  // Sort categories alphabetically
  const sortedCategories = Array.from(byCategory.keys()).sort((a, b) => 
    a.localeCompare(b)
  );

  for (const category of sortedCategories) {
    const categoryOffers = byCategory.get(category)!;
    output += `## ${category} (${categoryOffers.length} offers)\n\n`;
    
    for (const offer of categoryOffers) {
      output += `- **${offer.productName}** at ${offer.storeName}\n`;
      output += `  - Price: ${offer.price} kr\n`;
    }
    output += '\n';
  }

  return output;
}

// Initialize and run server
async function main() {
  await loadStores();

  const server = new Server(
    {
      name: 'matpriskollen-mcp',
      version: '1.0.0',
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
          const filtered = filterOffers(offers, params, stores);
          
          return {
            content: [
              {
                type: 'text',
                text: formatOffers(filtered)
              }
            ]
          };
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
