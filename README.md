# Matpriskollen MCP Server

An [MCP](https://modelcontextprotocol.io) server that gives AI assistants the current special offers (extrapriser) at Swedish grocery stores, using data from [matpriskollen.se](https://matpriskollen.se/). Ask things like *"What's on sale at my stores this week?"* or *"Suggest three dinners based on this week's offers"*.

It covers any store listed on matpriskollen.se: ICA, Coop, Lidl, Willys, Hemköp, City Gross and others.

## Tools

| Tool | What it does |
| --- | --- |
| `get_offers` | Current offers at your stores, grouped by category: product, sale price, comparison price, regular price, discount, conditions (such as "only with Lidl Plus" or "max 2 per household") and validity dates. Optional filters: `stores` (name or storeKey), `categories` (e.g. `["Kött"]`) and `search` (e.g. `"kyckling"`). |
| `get_categories` | The categories in the current offers, with counts. |
| `list_stores` | The stores you have configured. |
| `find_stores` | Stores near a Swedish postcode (`postalCode: "116 46"`) or a coordinate (`lat`, `lon`), with their storeKeys. |

## Quick start

You need [Node.js](https://nodejs.org) 22 or later.

### 1. Find your stores

Each store has a **storeKey** (a UUID). The easiest way to find yours is to start the server without any stores and ask your assistant to *"find grocery stores near postcode 116 46"*, since `find_stores` works without configuration. Or, from a clone of this repository:

```bash
npm install
npm run find-stores -- 11646          # all stores near a postcode
npm run find-stores -- 11646 lidl     # only names containing "lidl"
npm run find-stores -- 59.3143 18.0735
```

You can also copy the UUID from the end of a store's page URL on matpriskollen.se: `matpriskollen.se/butiker/<name>--<storeKey>`.

### 2. Add the server to your MCP client

The simplest setup runs the server straight from GitHub with `npx` and lists your stores in the `MATPRISKOLLEN_STORES` environment variable (comma-separated storeKeys).

**Claude Code**

```bash
claude mcp add matpriskollen --scope user \
  --env MATPRISKOLLEN_STORES=bcf04db4-8823-42a9-9533-d92feda8e7a9,bbc399d2-bec0-433a-b212-d1efb9ead7ed \
  -- npx -y github:kyngvesson/matpriskollen-mcp
```

**Claude Desktop** and other clients that use the `mcpServers` JSON format (on macOS `~/Library/Application Support/Claude/claude_desktop_config.json`, on Windows `%APPDATA%\Claude\claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "matpriskollen": {
      "command": "npx",
      "args": ["-y", "github:kyngvesson/matpriskollen-mcp"],
      "env": {
        "MATPRISKOLLEN_STORES": "bcf04db4-8823-42a9-9533-d92feda8e7a9,bbc399d2-bec0-433a-b212-d1efb9ead7ed"
      }
    }
  }
}
```

The example keys are ICA Supermarket Pelikan and Lidl Medborgarplatsen in Stockholm; replace them with your own. The first start takes a little longer while `npx` downloads and builds the server.

## Configuration

The server reads its store list from the first of these that is set:

1. **`MATPRISKOLLEN_STORES`**: comma-separated storeKeys. Store names are looked up automatically.
2. **`MATPRISKOLLEN_CONFIG`**: the path to a JSON config file.
3. **`config.json`** in the project folder, when running from a clone.

A config file is a list of stores, each with a `storeKey` and an optional display `name` (see [`config.example.json`](config.example.json)):

```json
[
  { "name": "ICA Supermarket Pelikan", "storeKey": "bcf04db4-8823-42a9-9533-d92feda8e7a9" },
  { "name": "Lidl Medborgarplatsen", "storeKey": "bbc399d2-bec0-433a-b212-d1efb9ead7ed" }
]
```

## Running from a clone

```bash
git clone https://github.com/kyngvesson/matpriskollen-mcp.git
cd matpriskollen-mcp
npm install                          # installs and builds
cp config.example.json config.json   # then edit config.json
claude mcp add matpriskollen --scope user -- node "$PWD/dist/index.js"
```

For other clients, use `node` as the command and the absolute path to `dist/index.js` as the argument.

## Development

```bash
npm run build      # compile TypeScript to dist/
npm run dev        # compile in watch mode
npm test           # build, then run the tests (no network needed)
npm run inspector  # try the tools in the MCP Inspector
```

Code layout:

- `src/index.ts`: the MCP server and its tools
- `src/api.ts`: the matpriskollen.se client, with a one-hour cache
- `src/offers.ts`: mapping, filtering and formatting of offers
- `src/config.ts`: loading the store list
- `src/find-stores.ts`: the `find-stores` command
- `test/`: tests, run with Node's built-in test runner

## How it works

matpriskollen.se has no public API, so this server uses the JSON endpoints its own website uses:

- `GET /api/v1/stores/{storeKey}/offers` for a store's offers
- `GET /api/v1/stores/{storeKey}` for a store's name and address
- `GET /api/v1/stores?lat=…&lon=…` for nearby stores
- `GET /api/geo/postal-code?postalCode=…` to turn a postcode into coordinates

Offers are cached for an hour. If matpriskollen.se can't be reached, the last cached offers are returned when there are any.

These endpoints are unofficial and undocumented, and may change without notice. If the server stops returning offers, `src/api.ts` is the place to look. Please use it for personal use at a reasonable request rate.

## Changelog

**2.0.0**: matpriskollen.se was rebuilt, and the old `web.matpriskollen.se` pages that version 1 scraped are gone. The server now uses the site's JSON API. Stores are identified by a single `storeKey` instead of `storeId` and `butikId`, so update old config files. New: `find_stores`, the `search` filter, more detail per offer, configuration through environment variables, and running with `npx`.

## License

[MIT](LICENSE). Not affiliated with Matpriskollen.
