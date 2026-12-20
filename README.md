# Matpriskollen MCP Server

A Model Context Protocol (MCP) server that provides grocery store special offers from [matpriskollen.se](https://matpriskollen.se/). It lets AI agents read current deals and suggest recipes based on them.

> **v2:** matpriskollen.se was rebuilt in 2026 and the old `web.matpriskollen.se` HTML pages are gone. This version uses the site's JSON API (`/api/v1/stores/...`) instead of scraping HTML, and stores are identified by a single `storeKey` UUID.

## Features

- 🏪 **Store management** in `config.json`
- 📦 **JSON API**: product, brand, sale/comparison/regular price, discount, conditions, membership requirement, origin and validity dates
- 🔍 **Filtering** by store, category or free-text search
- 📍 **Store finder** by coordinates
- ⚡ **1-hour cache**

## Installation

Requires Node.js 18+.

```bash
npm install   # also builds via the prepare script
```

## Configuration

`config.json` lists your stores:

```json
[
  { "name": "ICA Supermarket Pelikan", "storeKey": "bcf04db4-8823-42a9-9533-d92feda8e7a9" },
  { "name": "Lidl Medborgarplatsen",   "storeKey": "bbc399d2-bec0-433a-b212-d1efb9ead7ed" }
]
```

### Finding store keys

```bash
npm run find-stores -- <lat> <lon> [name filter]
# e.g. npm run find-stores -- 59.3143 18.0735 ica
```

Or use the `find_stores` MCP tool, or take the UUID from the end of a store page URL on matpriskollen.se (`/butiker/<name>--<uuid>`).

## Usage

### Claude Code

```bash
claude mcp add matpriskollen --scope user -- node /absolute/path/to/matpriskollen-mcp/dist/index.js
```

### Claude Desktop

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

## MCP Tools

- `get_offers({ stores?, categories?, search? })`: current offers grouped by category. `stores` matches name substrings or storeKeys, `categories` matches main category names (e.g. `"Kött"`), `search` matches product name, brand or subcategory.
- `list_stores()`: the configured stores.
- `get_categories()`: categories in the current offers, with counts.
- `find_stores({ lat, lon, limit? })`: nearby stores with storeKeys.

## Development

```bash
npm run build      # compile
npm run dev        # watch mode
npm run inspector  # MCP Inspector UI
```

## Notes

The API is unofficial and undocumented. If matpriskollen.se changes it, `src/scraper.ts` is the place to update. If a fetch fails, stale cached data is returned when available.
