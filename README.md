# OLX MCP Server

Why search for e-waste in your area by yourself if Claude can do it for you?

100% AI slop.

## Features

- 🌍 **Multi-Domain Support**: Search across 5 OLX domains (Portugal, Poland, Bulgaria, Romania, Ukraine)
- 🔍 **Search Listings**: Search with filters for category, location, price range, and sorting
- 📋 **Listing Details**: Get detailed information about specific listings including seller info
- 🎭 **Browser Automation**: Reliable web scraping using Playwright

<img width="739" height="858" alt="Screenshot 2025-09-02 at 22 47 54" src="https://github.com/user-attachments/assets/c6fee7a4-fa84-4ca5-9eb0-7dc8a1ed6c58" />

## Installation

### Requirements

- Node.js 20.19 or later
- Chromium for Playwright. Installation downloads it automatically; if that fails, run `npx playwright install chromium`.

This fork is installed from source. The `olx-mcp` package on npm is published from the [original project](https://github.com/l-margiela/olx-mcp) and does not include this fork's changes.

### 1. Build the server

```bash
git clone https://github.com/fabiosouzajr/mcp-server-olx-br.git
cd mcp-server-olx-br
npm install
npm run build
```

### 2. Configure Claude Desktop

1. **Locate your Claude Desktop config file:**
   - **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
   - **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`
   - **Linux**: `~/.config/Claude/claude_desktop_config.json`

2. **Add the server, using the absolute path to your clone:**

```json
{
  "mcpServers": {
    "olx-mcp": {
      "command": "node",
      "args": ["/absolute/path/to/mcp-server-olx-br/dist/index.js"]
    }
  }
}
```

On Windows, write the path with forward slashes, such as `C:/projects/mcp-server-olx-br/dist/index.js`.

3. **Restart Claude Desktop** to load the new configuration.

### Updating

```bash
git pull
npm install
npm run build
```

Then restart Claude Desktop.

## Usage

Once configured, you can use the following tools in your MCP client:

### Search Listings

Tool name: `searchListings`

Search for listings on any supported OLX domain with various filters:

```
Can you search for "apartments" in "Lisboa" on OLX Portugal with a maximum price of 1000 euros?
```

```
Search for "telefon" in "warszawa" on OLX Poland with prices between 100-500 PLN?
```

**Parameters:**

- `domain` (required): OLX domain ('olx.pt', 'olx.pl', 'olx.bg', 'olx.ro', 'olx.ua')
- `query` (optional): Search term, 1-100 characters
- `category` (optional): Category filter
- `location` (optional): Location filter
- `minPrice` (optional): Minimum price, 0 or more
- `maxPrice` (optional): Maximum price, not lower than `minPrice`
- `page` (default: 1): Page number
- `limit` (default: 20): Items per page, 1-50
- `sortBy` (default: 'relevance'): Sort order ('relevance', 'date', 'price-asc', 'price-desc')

At least one of `query`, `category` or `location` is required.

### Listing Details

Tool name: `getListingDetails`

Get detailed information about a specific listing from any supported domain:

```
Can you get the details for listing "ABC123" from OLX Portugal?
```

```
Show me details for listing "XYZ789" from OLX Poland including images?
```

**Parameters:**

- `domain` (required): OLX domain ('olx.pt', 'olx.pl', 'olx.bg', 'olx.ro', 'olx.ua')
- `listingId` (required): The ID of the listing (letters, digits, `.`, `_` and `-` only)
- `includeImages` (default: true): Include the listing's gallery image URLs
- `includeSellerInfo` (default: true): Include seller information

## Development

### Scripts

- `npm run build` - Build the TypeScript project
- `npm run dev` - Run the server from source with `tsx`
- `npm start` - Run the built server
- `npm test` - Run all tests
- `npm run lint` - Lint sources and tests
- `npm run type-check` - Type-check without emitting files
- `npm run ci` - Clean, lint, type-check, test with coverage (without the PT and PL scraper tests) and build
- `npm run clean` - Clean build artifacts

### Releasing

Releases are automated. Pushing a `v*` tag triggers `.github/workflows/release.yml`,
which runs the full CI pipeline, publishes to npm (with provenance), and creates
the GitHub Release:

```bash
npm version patch   # or minor/major; creates the version commit + v-tag
git push origin main --follow-tags
```

Do **not** run `npm publish` manually — CI publishes on the tag push, so a local
publish always fails with "cannot publish over previously published versions".
Verify with `gh run list` (green "Release" run) and `gh release view vX.Y.Z`.

## Troubleshooting

### MCP Inspector

For debugging MCP communication, you can use the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector node dist/index.js
```

## License

MIT License - see LICENSE file for details.
