# mcp-server-olx-br

An MCP server that lets Claude search OLX Brasil (olx.com.br) and read listing details.

Why search for e-waste in your area by yourself if Claude can do it for you?

100% AI slop.

## Features

- 🇧🇷 **OLX Brasil**: searches olx.com.br
- 🔍 **Search listings**: by words, category, state, city and price range, with sorting and pages
- 📋 **Listing details**: description, attributes, price, location, seller and images
- 🎭 **Browser automation**: reads pages with Playwright and reports an error when OLX blocks the request or ignores a filter

## Before you use it

olx.com.br refuses headless browsers, so **the server disguises its automation** by sending a desktop browser user agent. The site's `robots.txt` **disallows** the search and listing paths the server uses, and OLX's terms of use have not been reviewed. See [the decision record](docs/adr/0001-disguise-automation-to-reach-olx.md). Use it at your own risk.

## Installation

### Requirements

- Node.js 20.19 or later
- Chromium for Playwright. Installation downloads it automatically; if that fails, run `npx playwright install chromium`.

The server is distributed only as source on GitHub, not as an npm package.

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
    "mcp-server-olx-br": {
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

Once configured, you can use the following tools in your MCP client.

### Search listings

Tool name: `searchListings`

```
Procure bicicletas aro 29 em São Paulo até R$ 1.500
```

```
Quais são os anúncios mais recentes de geladeira em Ribeirão Preto?
```

**Parameters:**

- `query` (optional): words to search for, 1-100 characters
- `category` (optional): olx.com.br category slug, such as `ciclismo`
- `state` (optional): state code (UF), such as `SP` or `BA`
- `city` (optional): city name, such as `Ribeirão Preto`; requires `state`. Zones and neighbourhoods are not supported.
- `minPrice`, `maxPrice` (optional): whole reais, `maxPrice` not lower than `minPrice`
- `page` (default: 1): results page; OLX has 50 listings on a page
- `limit` (default: 50, at most 50): listings to return from that page
- `sortBy` (default: `relevance`): `relevance`, `date` (newest first), `price-asc` or `price-desc`

At least one of `query`, `category` or `state` is required.

#### Which cities work

All 27 state capitals were checked on the live site on 2026-12-14. For São Paulo and Rio de Janeiro, nearly every city's address comes from OLX's own sitemaps. Elsewhere OLX publishes city addresses for only some cities, and the server has to assume the rest, so **some smaller cities cannot be searched**. You then get an error saying to search the whole state; the search is never silently widened.

`scripts/generate-locations.mjs` rebuilds the city table.

### Listing details

Tool name: `getListingDetails`

```
Mostre os detalhes do anúncio 1489436908
```

**Parameters:**

- `listingId` (required): the numeric id returned by `searchListings`
- `includeImages` (default: true): include the listing's image URLs
- `includeSellerInfo` (default: true): include the seller's name and whether it is a business

## Development

### Scripts

- `npm run build` - Build the TypeScript project
- `npm run dev` - Run the server from source with `tsx`
- `npm start` - Run the built server
- `npm test` - Run all tests (no network)
- `npm run test:live` - Search and open a listing on the real olx.com.br
- `npm run lint` - Lint sources and tests
- `npm run type-check` - Type-check without emitting files
- `npm run ci` - Clean, lint, type-check, test with coverage and build
- `npm run clean` - Clean build artifacts

## Troubleshooting

### "olx.com.br blocked the request (Cloudflare)"

olx.com.br may block automated traffic, especially after many requests in a short time. The server does not retry a block. Wait before trying again.

### "search page format changed" or "listing page format changed"

OLX changed its pages. `npm run test:live` checks that the site still parses.

### MCP Inspector

For debugging MCP communication, you can use the MCP Inspector:

```bash
npx @modelcontextprotocol/inspector node dist/index.js
```

## Credits

Forked from [l-margiela/olx-mcp](https://github.com/l-margiela/olx-mcp), a server for the European OLX sites.

## License

MIT License - see LICENSE file for details.
