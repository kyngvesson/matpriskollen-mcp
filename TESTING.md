# Test the MCP Server

This file contains test scenarios for the Matpriskollen MCP server.

## Prerequisites

The server must be built:
```bash
npm run build
```

## Testing with MCP Inspector

The easiest way to test is using the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector node dist/index.js
```

This will open a web interface where you can:
1. See all available tools
2. Call tools with different parameters
3. View responses and errors

## Manual Testing with Claude Desktop

1. Add the server to your Claude Code or Claude Desktop config (see README.md)
2. Restart Claude Desktop
3. Look for the 🔌 icon showing connected MCP servers
4. Try these prompts:
   - "What grocery stores do you have access to?"
   - "Show me all current offers"
   - "What vegetables are on sale?"
   - "Show me protein offers from ICA Maxi"
   - "Suggest a recipe based on current deals"

## Example Tool Calls

### List all stores
```json
{
  "name": "list_stores"
}
```

### Get all categories
```json
{
  "name": "get_categories"
}
```

### Get all offers
```json
{
  "name": "get_offers"
}
```

### Get offers from specific stores
```json
{
  "name": "get_offers",
  "arguments": {
    "storeNames": ["ICA Maxi"]
  }
}
```

### Get offers by category
```json
{
  "name": "get_offers",
  "arguments": {
    "categories": ["protein", "grönsaker"]
  }
}
```

## Troubleshooting

### Server won't start
- Check that `npm run build` completed successfully
- Verify `config.json` is valid JSON
- Check the logs for error messages

### No offers returned
- The website might have changed structure (check `src/scraper.ts`)
- Network issues connecting to matpriskollen.se
- Store IDs in config might be invalid

### Cache issues
- Cache lasts 1 hour by default
- Restart the server to clear cache
- Check logs for "[Cache]" messages

## Next Steps

Once verified working:
1. Test with real prompts in Claude Desktop
2. Adjust store IDs in `config.json` for your local stores
3. Monitor the scraper performance and adjust caching if needed
4. Update HTML parsing in `scraper.ts` if the website changes
