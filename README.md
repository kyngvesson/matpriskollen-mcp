# Matpriskollen MCP Server

A Model Context Protocol (MCP) server that provides grocery store special offers from [matpriskollen.se](https://web.matpriskollen.se/). This server enables AI agents to access current deals and suggest recipes based on available offers.

## Features

- 🏪 **Store Management**: Configure multiple grocery stores in `config.json`
- 🔍 **Offer Scraping**: Fetches special offers from matpriskollen.se with smart caching (1-hour TTL)
- 📊 **Category Organization**: Automatically categorizes offers (protein, vegetables, dairy, etc.)
- 🎯 **Flexible Filtering**: Filter offers by store names, IDs, or categories
- ⚡ **Efficient Caching**: Minimizes web scraping with intelligent cache management

## Installation

1. Install dependencies:
```bash
npm install
```

2. Build the project:
```bash
npm run build
```

## Configuration

Edit `config.json` to add or remove stores. Each store needs three fields:

```json
[
  {
    "name": "Lidl Fruängen",
    "storeId": "711",
    "butikId": "e22591ff-9138-4bf1-ba2e-6bffe8b2ba29"
  },
  {
    "name": "Hemköp Fruängen",
    "storeId": "3426",
    "butikId": "77626d44-4104-4c9b-8936-c99a0258146e"
  }
]
```

- `name`: Your friendly name for the store
- `storeId`: ID used in the cookie (e.g., "711")
- `butikId`: UUID used to identify offers on the page

### Finding Store IDs

1. Visit [matpriskollen.se](https://web.matpriskollen.se/)
2. Select stores you want
3. **For storeId**: Check the `_SelectedStores` cookie in your browser's developer tools
   - Cookie format: `"%2C711%2C3426%2C3902"`
   - Extract the numeric IDs (e.g., `711`, `3426`, `3902`)
4. **For butikId**: View the page source and search for `butikId=` in the "add to cart" links
   - Format: `?butikId=e22591ff-9138-4bf1-ba2e-6bffe8b2ba29`
   - Extract the UUID

## Usage with Claude Desktop

Add this to your Claude Desktop configuration file:

**macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "matpriskollen": {
      "command": "node",
      "args": ["/absolute/path/to/matpriskollen-mcp/dist/index.js"]
    }
  }
}
```

Replace `/absolute/path/to/matpriskollen-mcp` with the actual path to this project.

## MCP Tools

### `get_offers`

Fetch current special offers from configured stores.

**Parameters:**
- `storeNames` (optional): Array of store names to filter by (e.g., ["Lidl", "ICA"])
- `storeIds` (optional): Array of store IDs from cookie to filter by (e.g., ["711", "808"])
- `categories` (optional): Array of category names to filter by

**Returns:** List of offers with product name (including volume), price, store name, and category.

**Example:**
```typescript
// Get all offers
get_offers()

// Get offers from specific store by ID
get_offers({ storeIds: ["711"] })

// Get offers from Lidl stores
get_offers({ storeNames: ["Lidl"] })

// Get protein offers
get_offers({ categories: ["Kött"] })

// Combine filters
get_offers({ storeIds: ["711", "808"], categories: ["Grönsaker", "Frukt & bär"] })
```

### `list_stores`

Returns all configured stores with their names and IDs.

**Example:**
```typescript
list_stores()
```

### `get_categories`

Returns all available offer categories from the website.

**Example:**
```typescript
get_categories()
```

## Development

**Check which stores have offers:**
```bash
npm run check-stores
```

**Watch mode for development:**
```bash
npm run dev
```

**Build for production:**
```bash
npm run build
```

**Start the server:**
```bash
npm start
```

**Test with MCP Inspector:**
```bash
npm run inspector
```

This will open a web interface where you can test the MCP tools interactively.

## How It Works

1. **Store Configuration**: Stores are defined in `config.json` with name, storeId (for cookie), and butikId (for matching)
2. **Web Scraping**: The server scrapes matpriskollen.se using the `_SelectedStores` cookie with storeIds
3. **Category Discovery**: Fetches all available categories from the main page
4. **Offer Extraction**: Scrapes offers from all category pages (currently 23 categories)
5. **butikId Matching**: Each offer contains a butikId that is matched against the config to get the friendly store name
6. **HTML Parsing**: Extracts product names, prices, volumes, and butikIds from offer tables
7. **Caching**: Results are cached for 1 hour to minimize requests
8. **Filtering**: Offers can be filtered by store ID (cookie ID), store name, or category
9. **MCP Tools**: Exposes three tools that AI agents can call to access the data

## Recipe Suggestions

The MCP server provides the data; your AI agent handles recipe suggestions. The server:
- Fetches offers from all configured stores
- Includes store chain name to distinguish between stores in the same location (e.g., "Lidl Fruängen" vs "Coop Fruängen")
- Covers all available categories including vegetables, meat, dairy, snacks, and more
- Provides current sale prices with volume information
- Groups offers by category for easy scanning

Your AI agent can use this data to:
- Suggest recipes based on available ingredients on sale
- Filter offers by specific stores or chains
- Optimize for maximum savings
- Focus on healthy options (vegetables, protein)
- Consider dietary restrictions

## Technical Details

- **Language**: TypeScript
- **MCP SDK**: `@modelcontextprotocol/sdk`
- **Dependencies**: Minimal (only MCP SDK + TypeScript)
- **Web Scraping**: Native Node.js `fetch` API
- **Cache TTL**: 1 hour (3600000ms)
- **Transport**: stdio (standard input/output)

## Notes

⚠️ **HTML Parsing**: The scraper uses regex-based HTML parsing. If matpriskollen.se changes their HTML structure, the parsing logic in `src/scraper.ts` may need updates.

⚠️ **Cache Behavior**: If scraping fails, the server will return stale cache data if available. Check logs for cache status.

⚠️ **butikId Requirement**: Each store must have a valid `butikId` that matches the UUID used on matpriskollen.se. Offers without a matching butikId in your config will be filtered out. Use `npm run check-stores` to verify all stores have offers.

## License

MIT
