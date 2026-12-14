# OLX Brasil (olx.com.br) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the MCP server's `searchListings` and `getListingDetails` tools work on olx.com.br, replacing the five European OLX domains.

**Architecture:** olx.com.br is a different application from the European OLX sites, so the old shared selectors are dropped instead of adapted. Search pages are read from the React data the server streams into the HTML (`self.__next_f.push`), and listing pages from the `#initial-data` JSON. Both parsers are pure functions over strings, unit-tested with synthetic fixtures; a thin Playwright class fetches pages and turns blocks, redirects and ignored filters into explicit errors.

**Tech Stack:** TypeScript 5.9 (strict, ESM, Node16 modules), Playwright 1.66 (Chromium), zod 4.6, Vitest 4.1, `@modelcontextprotocol/sdk` 1.32.

**Spec:** None written. Requirements come from the user's request ("enable olx.com.br; other OLX countries need not be kept"). The site behaviour below was measured on 2026-12-12 and 2026-12-14 with headless Chromium and serves as the spec. Terms are defined in `GLOSSARY.md`; the decision to disguise automation is `docs/adr/0001-disguise-automation-to-reach-olx.md`.

## Site facts (measured 2026-12-12 and 2026-12-14)

| Need | olx.com.br behaviour |
|---|---|
| Access | Plain HTTP clients (curl) get Cloudflare 403 "Attention Required!", even for `robots.txt`. Headless Chromium via Playwright gets 200 only when it sends a desktop browser user agent; with its default user agent it gets 403 (re-measured 2026-12-14). A 403 page contains `cf-error-details`. |
| robots.txt | Disallows `/vi/` and the query strings this plan uses (`q`, `o`, `ps`, `pe`, `sf`, `sp`). It lists per-state sitemaps. |
| Search URL | `https://www.olx.com.br/brasil?q=<query>` |
| Category | first path segment, e.g. `/ciclismo?q=…`, `/ciclismo/estado-sp`. Unknown slug redirects to `https://www.olx.com.br/` (no search data). |
| State | `/estado-<uf lowercase>`, e.g. `/estado-sp` → server applies `loc_state_id=35` |
| City | `/estado-sp/<region-slug>/<city-slug>`, e.g. `/estado-sp/regiao-de-ribeirao-preto/ribeirao-preto` → `loc_municipality_id=3543402` (no `loc_state_id`). A region alone (`/estado-sp/regiao-de-ribeirao-preto`) is **silently ignored** and searches the whole state (so does `/estado-sp/sao-paulo-e-regiao`, although that region is real). |
| Unrecognised city path | HTTP 410, e.g. `/estado-sp/ribeirao-preto` (no region). |
| Zone-split cities | São Paulo, Rio de Janeiro and Belo Horizonte have no city slug: `/estado-sp/sao-paulo-e-regiao/sao-paulo` returns 200 and **drops the location** (all of Brazil). Choosing the city in the site's own location picker navigates to `…/sao-paulo-e-regiao/centro`, `…/rio-de-janeiro-e-regiao/centro` and `…/belo-horizonte-e-regiao/barreiro`, and shows only the city name. Every zone segment applies the whole municipality (`zona-sul`, `zona-norte`, `centro` gave the same São Paulo total; `barreiro` and `pampulha` the same Belo Horizonte total). Brasília has a normal slug (`distrito-federal-e-regiao/brasilia`). |
| Location lookup | `https://location-autocomplete.olx.com.br/v2/location?q=<name>` returns names and municipality ids but **not the region**, and its `path` (`estado-sp/ribeirao-preto`) returns 410 as a search URL. It is not used. |
| Location slugs | `https://www.olx.com.br/<uf>/sitemap1.xml` lists `/estado-<uf>/<region>/<city>`. Small states list few cities (Acre: `rio-branco` and `outras-cidades`). |
| Removed listing | `/vi/<id>` returns HTTP 410, and the page still has `#initial-data`, with `ad` holding only `listId`. |
| Price | `ps=<min>&pe=<max>` → server applies `price=100-500` |
| Sort | relevance: no param · newest: `sf=1` (`sort=date`) · lowest price: `sp=1` (`sort=price`) · highest price: `sp=5` (`sort=biggest_price`). `sp=2` is `price_relevance` and `sp=3` is ignored; don't use them. |
| Page | `o=<n>` (`o=2` → `pageIndex` 2). 50 ads per page. |
| Search data | Streamed in `<script>self.__next_f.push([1,"<JSON string literal>"])</script>` chunks. Decoded and joined, the payload contains `"ads":[…]` (50 real ads plus entries like `{"advertisingId":…}` without `listId`), then `"pageIndex":1,"totalOfAds":70206,…,"pageSize":50,…,"topazioQuery":"app=…&sort=relevance&q=bicicleta&search_category=6060&o=1"`. A later `"topoVipSelection":{…,"ads":[]}` also exists. `topazioQuery` is how the server interpreted the URL. A search with no matches has `"totalOfAds":0`. |
| Search ad fields | `listId` (number), `subject`, `priceValue` (`"R$ 580"`), `url` (absolute, ends with listId, host per state e.g. `sp.olx.com.br`), `date` (unix seconds, last bump), `location` (`"Ribeirão Preto, Jardim Botânico"`), `locationDetails` `{municipality, neighbourhood, uf, ddd}`, `categoryName`, `images[].original` |
| Listing by id | `https://www.olx.com.br/vi/<listId>` redirects to the listing page |
| Listing data | `<script id="initial-data" type="text/plain" data-json="…">`; the parsed JSON has `ad` with `listId`, `subject`, `body`, `priceValue`, `showPrice`, `categoryName`, `origListTime` (unix s), `friendlyUrl`, `professionalAd`, `user.name`, `images[].original`, `location {neighbourhood, municipality, uf, zone}`, `properties[] {name, label, value}` |

## Global Constraints

- Node `>=20.19.0`; no new runtime dependencies. Two new dev files (`vitest.live.config.ts`, `scripts/generate-locations.mjs`); no new dev dependencies.
- ESM: relative imports end in `.js`. TS options `noUncheckedIndexedAccess` and `noPropertyAccessFromIndexSignature` are on: read parsed JSON as `unknown` and narrow it.
- `npm run lint`, `npm run type-check`, `npm run format:check` and `npm test` pass at the end of every task.
- Fixtures are synthetic. Do not commit captured olx.com.br pages: they contain sellers' names and ids.
- One page load per tool call. Do not retry a Cloudflare block.
- Authorised by the project owner (2026-12-14): the server may disguise its automation by sending a desktop browser user agent, which olx.com.br requires. Nothing beyond that: no stealth plugins, CAPTCHA solving, proxy rotation or other fingerprint spoofing.
- Errors that retrying cannot fix are thrown as `NonRetryableError` from `src/scrapers/base/scraper.interface.ts`.
- User-facing text (tool descriptions, errors) is English; OLX's own strings (prices, locations) pass through unchanged.

## Review Focus

1. **Cloudflare blocks the request.** Expect a clear error saying olx.com.br blocked it, returned at once (not retried), never an empty result. Test in Task 4.
2. **Category or city not recognised.** A city missing from the table fails before any page load; otherwise expect an error naming the filter, never a silently wider search (some paths widen, unknown categories redirect home, unknown city paths return 410). Tests in Tasks 1 and 4.
3. **OLX changes the search page format.** Expect an error naming the missing marker; a genuine zero-match search still returns an empty list. Test in Task 2.
4. **Accents and spaces.** Queries ("fogão") are percent-encoded in `q`, not stripped; city names ("Ribeirão Preto", "ribeirao preto") resolve to the same slug. Tests in Task 1.
5. **Listing sold or removed.** Expect "not found or no longer available", not a parse crash or retries. Test in Task 4.

---

## File Structure

```diff
 src/
 ├── core/
 │   ├── server.ts               # M: one OlxBrScraper instead of the factory
-│   └── types.ts                # M: drop OLX domain types; keep Result, Brand, MCPTool, ScraperConfig
+│   └── types.ts
 ├── scrapers/
 │   ├── base/scraper.interface.ts   # unchanged
-│   └── olx/                    # D: all files (5-domain config, selectors, PT/PL scrapers, factory, tests)
+│   └── olx-br/
+│       ├── types.ts            # SearchFilters, Listing, SearchResult, ListingSource, UFS
+│       ├── locations.ts        # resolveCity
+│       ├── locations.generated.ts  # city slug → region slug, per state
+│       ├── search-url.ts       # buildSearchUrl, assertSearchApplied
+│       ├── format.ts           # formatLocation
+│       ├── search-parser.ts    # parseSearchPage
+│       ├── listing-parser.ts   # parseListingData
+│       └── olx-br.scraper.ts   # Playwright fetching + error mapping
 ├── tools/…                     # M: take a ListingSource, no domain argument
 └── validation/schemas/listing.schema.ts   # M: BR inputs; unused schemas removed
 scripts/
+└── generate-locations.mjs      # rebuilds locations.generated.ts from the OLX sitemaps and the IBGE city list
 tests/
+├── fixtures/olx-br.ts          # synthetic search page / listing JSON builders
+└── live/olx-br.live.test.ts    # opt-in, hits the real site
```

---

### Task 1: Brazilian types and search URL

**Files:**
- Create: `src/scrapers/olx-br/types.ts`, `src/scrapers/olx-br/search-url.ts`, `src/scrapers/olx-br/locations.ts`, `src/scrapers/olx-br/locations.generated.ts`, `scripts/generate-locations.mjs`
- Test: `src/scrapers/olx-br/search-url.test.ts`, `src/scrapers/olx-br/locations.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `export const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'] as const;` and `export type Uf = (typeof UFS)[number];`
  - `export type SortOrder = 'relevance' | 'date' | 'price-asc' | 'price-desc';`
  - `export type ListingId = Brand<string, 'ListingId'>;` (import `Brand` from `../../core/types.js`)
  - `SearchFilters { query?; category?; state?: Uf; city?; minPrice?; maxPrice?; page?; limit?; sortBy?: SortOrder }` (all `readonly`, optional props typed `T | undefined`; `city` is a plain city name such as `"Ribeirão Preto"` and needs `state`)
  - `Listing { id: ListingId; title: string; url: string; price?; location?; category?; imageUrl?; images?: readonly string[]; publishedAt?: Date; description?; seller?: { name?: string; professional: boolean }; attributes?: ReadonlyArray<{ label: string; value: string }> }`
  - `SearchResult { listings: Listing[]; totalCount; currentPage; totalPages; hasNextPage }`
  - `ListingDetailsOptions { includeImages?: boolean; includeSellerInfo?: boolean }`
  - `ListingSource { scrape(filters: SearchFilters, signal?: AbortSignal): Promise<Result<SearchResult>>; getListingDetails(id: ListingId, signal?: AbortSignal, options?: ListingDetailsOptions): Promise<Result<Listing>> }`
- Produces (`locations.generated.ts`, written by the script, never by hand): `export const CITY_REGIONS: Readonly<Record<Uf, Readonly<Record<string, string>>>>`, city slug → region slug. A `.ts` file, because `module: Node16` rejects JSON import attributes.
- Produces (`locations.ts`): `resolveCity(state: Uf, city: string): string` returning `"<region-slug>/<city-slug>"`; throws `NonRetryableError`
- Produces (`search-url.ts`):
  - `export const OLX_BR_BASE_URL = 'https://www.olx.com.br';`
  - `buildSearchUrl(filters: SearchFilters): string`
  - `assertSearchApplied(filters: SearchFilters, appliedQuery: string): void`; throws `NonRetryableError`

- [ ] **Step 1: Write the failing tests** in `search-url.test.ts`:

```ts
describe('buildSearchUrl', () => {
  it('searches all of Brazil by default', () =>
    expect(buildSearchUrl({ query: 'bicicleta' })).toBe('https://www.olx.com.br/brasil?q=bicicleta'));
  it('puts category before the state and city', () =>
    expect(buildSearchUrl({ category: 'ciclismo', state: 'SP', city: 'Ribeirão Preto' }))
      .toBe('https://www.olx.com.br/ciclismo/estado-sp/regiao-de-ribeirao-preto/ribeirao-preto'));
  it('uses the category alone without /brasil', () =>
    expect(buildSearchUrl({ category: 'ciclismo', query: 'caloi' })).toBe('https://www.olx.com.br/ciclismo?q=caloi'));
  it('encodes accents and spaces in the query', () =>
    expect(buildSearchUrl({ query: 'fogão 4 bocas' })).toBe('https://www.olx.com.br/brasil?q=fog%C3%A3o+4+bocas'));
  it.each([
    ['date', 'sf=1'], ['price-asc', 'sp=1'], ['price-desc', 'sp=5'],
  ] as const)('maps sort %s to %s', (sortBy, param) =>
    expect(buildSearchUrl({ query: 'x', sortBy })).toBe(`https://www.olx.com.br/brasil?q=x&${param}`));
  it('adds price range and page, omitting page 1 and relevance', () => {
    expect(buildSearchUrl({ query: 'x', minPrice: 100, maxPrice: 500, page: 2, sortBy: 'relevance' }))
      .toBe('https://www.olx.com.br/brasil?q=x&ps=100&pe=500&o=2');
    expect(buildSearchUrl({ query: 'x', page: 1 })).toBe('https://www.olx.com.br/brasil?q=x');
  });
});

describe('assertSearchApplied', () => {
  const base = 'app=listing-desktop&lim=50&sort=relevance&q=x&o=1';
  it('accepts a matching query', () => expect(() => assertSearchApplied({ query: 'x' }, base)).not.toThrow());
  it('rejects a state the server ignored', () =>
    expect(() => assertSearchApplied({ query: 'x', state: 'SP' }, base)).toThrow(/state SP/));
  it('rejects a city the server widened to the state', () =>
    expect(() => assertSearchApplied({ state: 'SP', city: 'Campinas' }, `${base}&loc_state_id=35`)).toThrow(/city Campinas/));
  it('accepts a city applied as a municipality', () =>
    expect(() => assertSearchApplied({ state: 'SP', city: 'Ribeirão Preto' }, `${base}&loc_municipality_id=3543402`)).not.toThrow());
  it('rejects an ignored price range', () =>
    expect(() => assertSearchApplied({ query: 'x', minPrice: 1 }, base)).toThrow(/price/));
  it('rejects a different sort or page', () => {
    expect(() => assertSearchApplied({ query: 'x', sortBy: 'price-desc' }, base)).toThrow(/sort/);
    expect(() => assertSearchApplied({ query: 'x', page: 3 }, base)).toThrow(/page/);
  });
  it('throws NonRetryableError', () =>
    expect(() => assertSearchApplied({ query: 'x', state: 'SP' }, base)).toThrow(NonRetryableError));
});
```

  and in `locations.test.ts`:

```ts
it.each(['Ribeirão Preto', 'ribeirao preto', 'RIBEIRÃO  PRETO'])('resolves %s', name =>
  expect(resolveCity('SP', name)).toBe('regiao-de-ribeirao-preto/ribeirao-preto'));
it.each([
  ['SP', 'São Paulo', 'sao-paulo-e-regiao/centro'],
  ['RJ', 'Rio de Janeiro', 'rio-de-janeiro-e-regiao/centro'],
  ['MG', 'Belo Horizonte', 'belo-horizonte-e-regiao/barreiro'],
] as const)('searches the whole of %s capital through a zone path', (uf, name, path) =>
  expect(resolveCity(uf, name)).toBe(path));
it.each(['Zona Sul', 'Zona Norte', 'Centro', 'Alphaville', 'Outras Cidades', 'Atlantis'])('rejects %s', name =>
  expect(() => resolveCity('SP', name)).toThrow(NonRetryableError));
```

- [ ] **Step 2: Run** `npx vitest --run src/scrapers/olx-br/search-url.test.ts src/scrapers/olx-br/locations.test.ts`. Expected: FAIL (module not found).

- [ ] **Step 3: Generate the city table, then implement `types.ts`, `locations.ts` and `search-url.ts`.**
  `scripts/generate-locations.mjs`: with Playwright and the same user agent as the scraper, load `/<uf>/sitemap1.xml` for each of the 27 states, one every 4 s, stopping on a block. Keep entries matching exactly `/estado-<uf>/<region>/<city>` whose city slug is a municipality of that state, using the IBGE list (`https://servicodados.ibge.gov.br/api/v1/localidades/estados/<UF>/municipios`, compared the same way as in `resolveCity`); this drops zones, districts and `outras-cidades`. Add the zone-split cities: `SP: sao-paulo → sao-paulo-e-regiao`, `RJ: rio-de-janeiro → rio-de-janeiro-e-regiao`, `MG: belo-horizonte → belo-horizonte-e-regiao`. Write the `.ts` file and format it with Prettier. Fail without writing if a state yields no city, SP yields fewer than 600, two cities of a state differ only by hyphens, or a state capital is missing (if one is, report it: it is probably split into zones; find the URL the location picker produces for it).
  `resolveCity` compares names with accents, case, spaces, hyphens and apostrophes removed. For the zone-split cities the returned city segment is the one the site uses: `centro` for São Paulo and Rio de Janeiro, `barreiro` for Belo Horizonte. An unknown name throws `NonRetryableError` `unknown city "<name>" in <UF>: search the whole state instead`.
  In `search-url.ts`, path = `/` + segments `[category, state ? 'estado-' + uf.toLowerCase() : undefined, city ? resolveCity(state, city) : undefined]` without the empty ones; when there is neither category nor state the path is `/brasil`. Build query params with `URLSearchParams` in the order `q, ps, pe, sf|sp, o` (`o` only when `page > 1`).
  `assertSearchApplied` reads `appliedQuery` with `URLSearchParams` and checks, in this order: city → `loc_municipality_id` present; state without city → `loc_state_id` present; min or max price → `price` present; `sort` equals `relevance|date|price|biggest_price` for `relevance|date|price-asc|price-desc`; `o` equals `page ?? 1`. Error text: `` `olx.com.br ignored the ${what} filter (applied: ${appliedQuery})` `` where `what` is e.g. `state SP`, `city Campinas`, `price`, `sort price-desc`, `page 3`.

- [ ] **Step 4: Run** the same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/scrapers/olx-br scripts
git commit -m "feat(olx-br): build search URLs and verify applied filters"
```

---

### Task 2: Search page parser

**Files:**
- Create: `src/scrapers/olx-br/format.ts`, `src/scrapers/olx-br/search-parser.ts`, `tests/fixtures/olx-br.ts`
- Test: `src/scrapers/olx-br/search-parser.test.ts`

**Interfaces:**
- Consumes: `Listing`, `SearchResult`, `ListingId` (Task 1)
- Produces:
  - `formatLocation(parts: { neighbourhood?: string | null; municipality?: string | null; uf?: string | null }): string | undefined`: `"Jardim Botânico, Ribeirão Preto - SP"`; missing parts dropped; `undefined` when all are missing
  - `parseSearchPage(html: string): { result: SearchResult; appliedQuery: string }`
  - fixtures: `searchAd(overrides?: Record<string, unknown>): Record<string, unknown>`, with defaults `listId: 1489436908`, `subject: 'BICICLETA ARO 26 CALOI ALUMÍNIO '` (trailing space as on the site), `priceValue: 'R$ 580'`, `url` and `images[0].original` as in the Step 1 expectation, `date: 1796994363`, `location: 'Ribeirão Preto, Jardim Botânico'`, `locationDetails: { municipality: 'Ribeirão Preto', neighbourhood: 'Jardim Botânico', uf: 'SP', ddd: '16' }`, `categoryName: 'Ciclismo'`; `searchPageHtml(opts: { ads: unknown[]; totalOfAds: number; pageIndex?: number; pageSize?: number; topazioQuery?: string }): string`. `searchPageHtml` serialises `{"ads":[…]}`, then `"pageIndex"`, `"totalOfAds"`, `"pageSize"`, `"topazioQuery"`, then `"topoVipSelection":{"ads":[]}`, splits the string in two in the middle of the ads array, and wraps each half as `<script>self.__next_f.push([1,${JSON.stringify(half)}])</script>`.

- [ ] **Step 1: Write the failing tests** in `search-parser.test.ts`:

```ts
it('maps ads to listings', () => {
  const { result, appliedQuery } = parseSearchPage(searchPageHtml({
    ads: [searchAd()], totalOfAds: 1, topazioQuery: 'sort=relevance&q=bicicleta&o=1' }));
  expect(result.listings[0]).toEqual({
    id: '1489436908', title: 'BICICLETA ARO 26 CALOI ALUMÍNIO', price: 'R$ 580',
    location: 'Jardim Botânico, Ribeirão Preto - SP', category: 'Ciclismo',
    imageUrl: 'https://img.olx.com.br/images/34/342635501022878.jpg',
    url: 'https://sp.olx.com.br/regiao-de-ribeirao-preto/ciclismo/bicicleta-aro-26-caloi-aluminio-1489436908',
    publishedAt: new Date(1796994363 * 1000),
  });
  expect(appliedQuery).toBe('sort=relevance&q=bicicleta&o=1');
});
it('skips advertising slots and ads without a url', () => {
  const html = searchPageHtml({ ads: [{ advertisingId: 'slot-1' }, searchAd({ url: undefined }), searchAd({ listId: 2 })], totalOfAds: 2 });
  expect(parseSearchPage(html).result.listings.map(l => l.id)).toEqual(['2']);
});
it('leaves price undefined when the ad shows none', () => {
  expect(parseSearchPage(searchPageHtml({ ads: [searchAd({ priceValue: '' })], totalOfAds: 1 })).result.listings[0]?.price).toBeUndefined();
});
it('computes pagination from totals', () => {
  const { result } = parseSearchPage(searchPageHtml({ ads: [searchAd()], totalOfAds: 120, pageIndex: 2, pageSize: 50 }));
  expect(result).toMatchObject({ totalCount: 120, currentPage: 2, totalPages: 3, hasNextPage: true });
});
it('returns an empty result for a search with no matches', () => {
  expect(parseSearchPage(searchPageHtml({ ads: [], totalOfAds: 0 })).result)
    .toEqual({ listings: [], totalCount: 0, currentPage: 1, totalPages: 1, hasNextPage: false });
});
it('returns no listings past the last page', () => {
  expect(parseSearchPage(searchPageHtml({ ads: [], totalOfAds: 10, pageIndex: 3 })).result.listings).toEqual([]);
});
it('fails loudly when the streamed data is missing', () => {
  expect(() => parseSearchPage('<html><body></body></html>')).toThrow(/search page format changed.*totalOfAds/);
});
it('fails loudly when results exist but no ads were found', () => {
  expect(() => parseSearchPage(searchPageHtml({ ads: [], totalOfAds: 70206 }))).toThrow(NonRetryableError);
});
```

- [ ] **Step 2: Run** `npx vitest --run src/scrapers/olx-br/search-parser.test.ts`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement `format.ts` and `search-parser.ts`.** Algorithm:
  1. Collect every match of `/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g`, `JSON.parse('"' + match + '"')` each, and join them in page order. Chunks split strings mid-way, so join before parsing anything else.
  2. For every occurrence of `"ads":[`, find the matching `]` with a string-aware bracket scan, `JSON.parse` the slice, and keep the array with the most entries whose `listId` is a number. This skips `topoVipSelection.ads`.
  3. Read `totalOfAds`, `pageIndex`, `pageSize` with `/"key":(\d+)/` and `topazioQuery` with `/"topazioQuery":("(?:[^"\\]|\\.)*")/` + `JSON.parse`. A missing `totalOfAds` throws `NonRetryableError('olx.com.br search page format changed: totalOfAds not found')`. Defaults: `pageIndex` 1, `pageSize` 50, `topazioQuery` `''`.
  4. Map entries with numeric `listId` and string `url`: `title` = `subject.trim()`; `price` = `priceValue || undefined`; `location` = `formatLocation(locationDetails) ?? (location || undefined)`; `category` = `categoryName`; `imageUrl` = `images[0].original`; `publishedAt` = `new Date(date * 1000)` when `date` is a number. Omit undefined keys (the `toEqual` above relies on that).
  5. `totalPages = Math.max(1, Math.ceil(totalOfAds / pageSize))`; `hasNextPage = pageIndex < totalPages`. When `totalOfAds > 0`, `pageIndex <= totalPages` and no listings were mapped, throw `NonRetryableError` saying OLX reported N results but none were parsed.

- [ ] **Step 4: Run** the same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/scrapers/olx-br tests/fixtures
git commit -m "feat(olx-br): parse search results from the streamed page data"
```

---

### Task 3: Listing page parser

**Files:**
- Create: `src/scrapers/olx-br/listing-parser.ts`
- Modify: `tests/fixtures/olx-br.ts`
- Test: `src/scrapers/olx-br/listing-parser.test.ts`

**Interfaces:**
- Consumes: `Listing`, `ListingDetailsOptions` (Task 1), `formatLocation` (Task 2)
- Produces:
  - `parseListingData(json: string, options?: ListingDetailsOptions): Listing`
  - fixture `listingDataJson(adOverrides?: Record<string, unknown>): string` = `JSON.stringify({ ad: { ...defaults, ...adOverrides } })`. Defaults are the values in the Step 1 expectation: `listId: 1489436908`, `subject` with a trailing space, `body: 'Pouco uso, estado excelente.'`, `priceValue: 'R$ 580'`, `showPrice: true`, `categoryName: 'Ciclismo'`, `origListTime: 1787350060`, `friendlyUrl`, `professionalAd: false`, `user: { name: 'vendedor-teste' }`, two `images` with `original`, `location: { neighbourhood: 'Jardim Botânico', municipality: 'Ribeirão Preto', uf: 'SP', zone: 'regiao-de-ribeirao-preto' }`, `properties: [{ name: 'category', label: 'Categoria', value: 'Ciclismo' }, { name: 'sports_cycling_rim', label: 'Aro', value: 'Aro 26' }]`

- [ ] **Step 1: Write the failing tests** in `listing-parser.test.ts`:

```ts
it('maps the ad', () => {
  expect(parseListingData(listingDataJson())).toEqual({
    id: '1489436908', title: 'BICICLETA ARO 26 CALOI ALUMÍNIO', price: 'R$ 580',
    description: 'Pouco uso, estado excelente.', location: 'Jardim Botânico, Ribeirão Preto - SP',
    category: 'Ciclismo', url: 'https://sp.olx.com.br/regiao-de-ribeirao-preto/ciclismo/bicicleta-aro-26-caloi-aluminio-1489436908',
    publishedAt: new Date(1787350060 * 1000),
    imageUrl: 'https://img.olx.com.br/images/34/342635501022878.jpg',
    images: ['https://img.olx.com.br/images/34/342635501022878.jpg', 'https://img.olx.com.br/images/36/361603742963914.jpg'],
    seller: { name: 'vendedor-teste', professional: false },
    attributes: [{ label: 'Categoria', value: 'Ciclismo' }, { label: 'Aro', value: 'Aro 26' }],
  });
});
it('omits images and seller when not requested', () => {
  const listing = parseListingData(listingDataJson(), { includeImages: false, includeSellerInfo: false });
  expect(listing).not.toHaveProperty('images');
  expect(listing).not.toHaveProperty('imageUrl');
  expect(listing).not.toHaveProperty('seller');
});
it('hides the price when OLX does', () => {
  expect(parseListingData(listingDataJson({ showPrice: false })).price).toBeUndefined();
});
it('rejects data without an ad', () => {
  expect(() => parseListingData('{"urls":{}}')).toThrow(NonRetryableError);
  expect(() => parseListingData('not json')).toThrow(NonRetryableError);
  expect(() => parseListingData('{"ad":{"listId":"1"}}')).toThrow(NonRetryableError);
});
```

- [ ] **Step 2: Run** `npx vitest --run src/scrapers/olx-br/listing-parser.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement `parseListingData`.** Field sources: `listId`, `subject.trim()`, `showPrice !== false ? priceValue || undefined : undefined`, `body`, `formatLocation(location)`, `categoryName`, `friendlyUrl`, `origListTime`, `images[].original` (strings only), `user.name` + `professionalAd === true`, and `properties[] → {label, value}` (entries with string label and value). Invalid JSON, a missing numeric `ad.listId` or a missing string `ad.subject` throws `NonRetryableError('olx.com.br listing data format changed: …')`.

- [ ] **Step 4: Run** the same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/scrapers/olx-br tests/fixtures
git commit -m "feat(olx-br): parse listing details from initial-data"
```

---

### Task 4: OlxBrScraper (Playwright)

**Files:**
- Create: `src/scrapers/olx-br/olx-br.scraper.ts`
- Test: `src/scrapers/olx-br/olx-br.scraper.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 1-3; `PlaywrightScraper`, `NonRetryableError` from `src/scrapers/base/scraper.interface.ts`
- Produces: `export class OlxBrScraper extends PlaywrightScraper<SearchFilters, SearchResult> implements ListingSource` with `constructor(browser: Browser)`, `scrape(filters, signal?)`, `getListingDetails(id, signal?, options?)`, `validateQuery(query: unknown): query is SearchFilters`

**Behaviour:**
- Config passed to `super`: `baseUrl: OLX_BR_BASE_URL`, `timeout: 30000`, `retries: 3`, the existing desktop Chrome user agent string from the old `base-olx.scraper.ts` (required to get past the 403; see Global Constraints), `headless: true`.
- `scrape`: inside `retryOperation(() => withPage(…))`: `response = await page.goto(buildSearchUrl(filters), { waitUntil: 'domcontentloaded' })`; `html = await response.text()`; check for a block; on status 410 throw `NonRetryableError` `olx.com.br does not recognise this category or location: <requested path>`; check that `new URL(page.url()).pathname === new URL(requested).pathname`, otherwise throw `NonRetryableError` `olx.com.br redirected <requested path> to <final path>: the category or location was not recognised`; `parseSearchPage(html)`; `assertSearchApplied(filters, appliedQuery)`; slice listings to `filters.limit`. Return `createResult` / `createError` like the old class.
- Block check (shared private method): status 403, or status 503 with `Just a moment`, or HTML containing `cf-error-details` → `NonRetryableError('olx.com.br blocked the request (Cloudflare). Try again later.')`.
- `getListingDetails`: `goto(`${OLX_BR_BASE_URL}/vi/${encodeURIComponent(id)}`, { waitUntil: 'domcontentloaded' })`; block check on the response; status 404 or 410 → `NonRetryableError(`Listing ${id} not found or no longer available on olx.com.br`)`; `json = await page.$eval('#initial-data', el => el.getAttribute('data-json')).catch(() => null)`; null → `NonRetryableError('olx.com.br listing page format changed: #initial-data not found')`; otherwise `parseListingData(json, options)`.
- No URL cache: `/vi/<id>` resolves any id.

- [ ] **Step 1: Write the failing tests.** Fake `Browser` whose `newPage()` returns `{ goto, url, $eval, setDefaultTimeout, close }` as `vi.fn()`s; `goto` resolves `{ status: () => s, text: async () => html }`. Assign the implementations in `beforeEach` (the config sets `mockReset: true`).

```ts
it('returns parsed listings capped at limit', …)          // 3 ads, limit 2 → 2 listings; goto called with 'https://www.olx.com.br/brasil?q=x'
it('reports a Cloudflare block without retrying', …)       // status 403 → error /blocked/, goto called once
it('reports an unrecognised category', …)                  // url() returns 'https://www.olx.com.br/' → error /redirected \/naoexiste to \//
it('reports a filter OLX ignored', …)                      // state SP, topazioQuery without loc_state_id → error /state SP/
it('fetches details through /vi/<id>', …)                  // goto called with 'https://www.olx.com.br/vi/1489436908'; $eval returns listingDataJson()
it('reports a removed listing', …)                         // status 410 → error /1489436908 not found or no longer available/, goto called once
it('reports a changed listing page', …)                    // status 200, $eval rejects → error /format changed/
it('reports an unrecognised location', …)                  // search status 410 → error /does not recognise/, goto called once
it('retries a timeout', …)                                 // goto rejects once with Error('Timeout'), then succeeds → success, goto called twice
```

The real retry backoff is 1 s, so `vi.useFakeTimers()` with `vi.advanceTimersByTimeAsync` keeps the retry test fast.

- [ ] **Step 2: Run** `npx vitest --run src/scrapers/olx-br/olx-br.scraper.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `OlxBrScraper`** as specified above.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add src/scrapers/olx-br
git commit -m "feat(olx-br): fetch search and listing pages with explicit failure modes"
```

---

### Task 5: Switch the tools and server to olx.com.br; remove the old domains

**Files:**
- Modify: `src/validation/schemas/listing.schema.ts`, `src/tools/search/search-listings.tool.ts`, `src/tools/listing/get-listing-details.tool.ts`, `src/core/server.ts`, `src/core/types.ts`, `src/index.ts:41`, `package.json` (scripts), `tests/utils/test-helpers.ts`, `.github/workflows/ci.yml`
- Modify tests: `src/tools/search/search-listings.tool.test.ts`, `src/tools/listing/get-listing-details.tool.test.ts`, `src/core/server.test.ts`, `src/core/types.test.ts`
- Delete: `src/scrapers/olx/` (all 10 files), `integration-test.js` (imports the deleted factory)

**Interfaces:**
- Consumes: `OlxBrScraper`, `ListingSource`, `UFS`, `SearchFilters`, `Listing`, `SearchResult`, `ListingId` (Tasks 1-4)
- Produces:
  - `SearchListingsArgsSchema` = `z.object({ query?: string 1-100, category?: /^[a-z0-9]+(-[a-z0-9]+)*$/ max 60, state?: z.enum(UFS), city?: string 2-60, minPrice?: int ≥0, maxPrice?: int ≥0, page: int ≥1 default 1, limit: int 1-50 default 50, sortBy: enum default 'relevance' })` with refinements, each with a `.describe()` text: `maxPrice >= minPrice` (path `maxPrice`); `city` requires `state` (path `city`); at least one of `query`, `category`, `state` (path `query`). The `city` description says: `City name, e.g. "Ribeirão Preto"; requires state. Zones and neighbourhoods are not supported.`
  - `GetListingDetailsArgsSchema` = `z.object({ listingId: /^\d{1,15}$/, includeImages default true, includeSellerInfo default true })`
  - Delete the unused `GetCategoriesArgsSchema`, `GetLocationsArgsSchema`, `ListingSchema`, `SearchResultSchema`, `CategorySchema`, `LocationSchema`.
  - Tools: `constructor(private readonly source: ListingSource)`; descriptions name olx.com.br (Brazil); search passes the parsed args straight through as `SearchFilters`.
  - `core/types.ts` keeps only `Result`, `Brand`, `MCPTool`, `ScraperConfig` and the result helpers.

- [ ] **Step 1: Rewrite the tool tests** against a fake `ListingSource` (`{ scrape: vi.fn(), getListingDetails: vi.fn() }`) without `domain`. Keep the existing coverage (abort, errors, concurrency, input validation) and add:

```ts
it('passes Brazilian filters to the source', async () => {
  await tool.execute({ query: 'bicicleta', state: 'SP', city: 'Ribeirão Preto', sortBy: 'price-desc' });
  expect(source.scrape).toHaveBeenCalledWith(expect.objectContaining({ state: 'SP', city: 'Ribeirão Preto', sortBy: 'price-desc', page: 1, limit: 50 }), undefined);
});
it('rejects a city without a state', async () =>
  expect((await tool.execute({ query: 'x', city: 'Campinas' })).success).toBe(false));
it('rejects an unknown state', async () =>
  expect((await tool.execute({ query: 'x', state: 'XX' })).success).toBe(false));
it('accepts a state as the only criterion', async () =>
  expect((await tool.execute({ state: 'RJ' })).success).toBe(true));
it('rejects a non-numeric listing id', async () =>   // details tool
  expect((await details.execute({ listingId: 'ABC123' })).success).toBe(false));
```

  In `server.test.ts`, keep the existing tests; `initialize()` must still launch Chromium with the same options. In `types.test.ts`, delete the tests of removed types. Update `tests/utils/test-helpers.ts` factories to the new `Listing` shape (BR values, `seller: { name, professional }`).
- [ ] **Step 2: Run** `npm test`. Expected: FAIL (old imports and schemas).
- [ ] **Step 3: Implement**: the schemas and tools above; `server.ts` holds `private scraper?: OlxBrScraper`, created in `initialize()` and set to `undefined` in `cleanup()`. Delete `src/scrapers/olx/`. `index.ts` help says `Searches olx.com.br (Brazil)`. In `ci.yml`, replace `npm run test:unit && npm run test:tools` with `npm test`, which would otherwise skip the scraper tests. In `package.json`, `test:working` and `test:coverage:working` drop the `olx-pt`/`olx-pl` excludes, becoming `vitest --run` and `vitest --run --coverage`.
- [ ] **Step 4: Run** `npm test && npm run lint && npm run type-check && npm run format:check && npm run ci`. Expected: all pass. `grep -rnE "olx\.(pt|pl|bg|ro|ua)|OlxDomain|scraperFactory" src tests` prints nothing.
- [ ] **Step 5: Commit**

```bash
git add -A src tests package.json integration-test.js .github
git commit -m "feat!: serve olx.com.br only

Tools no longer take a domain. Search takes a state code, a city name and
a category slug; listing ids are OLX Brasil list ids."
```

---

### Task 6: Live check and documentation

**Files:**
- Create: `vitest.live.config.ts`, `tests/live/olx-br.live.test.ts`
- Modify: `vitest.config.ts` (exclude `**/*.live.test.ts`), `package.json` (`name`, `bin`, `repository`, `bugs`, `homepage`, `test:live` script, `description`, `keywords`, `postpack`), `package-lock.json`, `bin/olx-mcp-wrapper.js` (rename to `bin/mcp-server-olx-br.js`), `.github/workflows/release.yml` (delete), `src/index.ts` (help text), `examples/claude_desktop_config.json`, `README.md` (intro, Features, Installation, Usage)

- [ ] **Step 1: Write the live test.** `vitest.live.config.ts`: `include: ['tests/live/**/*.live.test.ts']`, `testTimeout: 120000`, and **no** `setupFiles` (`tests/setup.ts` mocks Playwright). Script: `"test:live": "vitest --run --config vitest.live.config.ts"`. The test launches Chromium and creates `new OlxBrScraper(browser)`:

```ts
it('searches and opens a listing on olx.com.br', async () => {
  const search = await scraper.scrape({ query: 'bicicleta', state: 'SP', city: 'Ribeirão Preto', sortBy: 'date', limit: 3 });
  expect(search.success).toBe(true);
  if (!search.success) return;
  expect(search.data.totalCount).toBeGreaterThan(0);
  expect(search.data.listings).toHaveLength(3);
  const first = search.data.listings[0]!;
  expect(first.url).toMatch(/^https:\/\/\w{2}\.olx\.com\.br\/.+-\d+$/);
  await new Promise(r => setTimeout(r, 5000)); // one request every few seconds
  const details = await scraper.getListingDetails(first.id);
  expect(details.success && details.data.title).toBeTruthy();
});
```

- [ ] **Step 2: Run** `npm run test:live`. Expected: PASS. If it fails with the Cloudflare block message, stop and report: that is a site decision, not a bug to work around (see Global Constraints). Then run `npm test` to confirm the live test is excluded from the default run.
- [ ] **Step 3: Update the docs.** README: describe the server as searching OLX Brasil; replace the parameter lists with the Task 5 schemas (`state` UF codes, `city` names with an example, `category` slug example `ciclismo`, sort options, `limit` default and max 50 (one OLX page), numeric `listingId`); add Portuguese example prompts ("Procure bicicletas aro 29 em São Paulo até R$ 1.500"); note under Troubleshooting that olx.com.br may block automated traffic and that `npm run test:live` checks the site still parses. In `package.json`, set `description` to "OLX Brasil (olx.com.br) MCP server: search listings and read listing details from Claude" and replace the country keywords with `brazil`, `brasil`, `olx-brasil`.
- [ ] **Step 3b: Rename the package** to `mcp-server-olx-br`, distributed only as source on GitHub: package and bin name, repository URLs (`https://github.com/fabiosouzajr/mcp-server-olx-br`), the help text and the example config. In `package.json` set `"private": true` and remove `publishConfig`, `prepublishOnly` and `postpack`. Delete `.github/workflows/release.yml` and the README "Releasing" section. In the README, state that the server disguises its automation and that olx.com.br `robots.txt` disallows the paths it uses, linking the ADR. Run `npm install --package-lock-only`. Keep the original author in `LICENSE` and `package.json`.
- [ ] **Step 4: Run** `npm run ci`. Expected: passes.
- [ ] **Step 5: Commit**

```bash
git add -A vitest.config.ts vitest.live.config.ts tests/live package.json package-lock.json bin .github src/index.ts examples README.md
git commit -m "test: add opt-in live check for olx.com.br; document Brazil usage"
```
