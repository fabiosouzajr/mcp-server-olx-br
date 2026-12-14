import { NonRetryableError } from '../base/scraper.interface.js';
import { formatLocation } from './format.js';
import { asArray, asNumber, asRecord, asString } from './json.js';
import type { Listing, ListingId, SearchResult } from './types.js';

const formatChanged = (what: string) =>
  new NonRetryableError(`olx.com.br search page format changed: ${what}`);

/** Decodes the body of a JSON string literal taken from the page. */
function decode(literal: string): string {
  try {
    return JSON.parse(`"${literal}"`) as string;
  } catch {
    throw formatChanged('streamed data is not readable');
  }
}

/** The page streams its React data as JSON string literals, cut at arbitrary points. */
function streamedPayload(html: string): string {
  const chunks = html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g);
  return [...chunks].map(match => decode(match[1] ?? '')).join('');
}

/** The JSON array opening at `start`, found by matching brackets outside strings. */
function arrayAt(text: string, start: number): { items: unknown[]; end: number } {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (char === '\\') i++;
      else if (char === '"') inString = false;
    } else if (char === '"') {
      inString = true;
    } else if (char === '[') {
      depth++;
    } else if (char === ']' && --depth === 0) {
      try {
        return { items: asArray(JSON.parse(text.slice(start, i + 1))), end: i + 1 };
      } catch {
        break;
      }
    }
  }
  return { items: [], end: start };
}

/**
 * The page has several `ads` arrays. The results are the one the pagination data
 * follows; failing that, the one with the most listings.
 */
function resultAds(payload: string): unknown[] {
  const key = '"ads":';
  let best: unknown[] = [];
  let bestCount = 0;
  for (let at = payload.indexOf(`${key}[`); at !== -1; at = payload.indexOf(`${key}[`, at + 1)) {
    const { items, end } = arrayAt(payload, at + key.length);
    if (payload.startsWith(',"pageIndex":', end)) return items;
    const count = items.filter(ad => asNumber(asRecord(ad)?.['listId']) !== undefined).length;
    if (count > bestCount) {
      best = items;
      bestCount = count;
    }
  }
  return best;
}

function toListing(value: unknown): Listing | undefined {
  const ad = asRecord(value);
  const listId = asNumber(ad?.['listId']);
  const url = asString(ad?.['url']);
  if (!ad || listId === undefined || !url) return undefined;

  const price = asString(ad['priceValue']);
  const details = asRecord(ad['locationDetails']) ?? {};
  const location =
    formatLocation({
      neighbourhood: asString(details['neighbourhood']),
      municipality: asString(details['municipality']),
      uf: asString(details['uf']),
    }) ?? asString(ad['location']);
  const category = asString(ad['categoryName']);
  const imageUrl = asString(asRecord(asArray(ad['images'])[0])?.['original']);
  const date = asNumber(ad['date']);

  return {
    id: String(listId) as ListingId,
    title: asString(ad['subject'])?.trim() ?? '',
    url,
    ...(price && { price }),
    ...(location && { location }),
    ...(category && { category }),
    ...(imageUrl && { imageUrl }),
    ...(date !== undefined && { publishedAt: new Date(date * 1000) }),
  };
}

const readNumber = (payload: string, key: string): number | undefined => {
  const match = payload.match(new RegExp(`"${key}":(\\d+)`));
  return match ? Number(match[1]) : undefined;
};

export function parseSearchPage(html: string): { result: SearchResult; appliedQuery: string } {
  const payload = streamedPayload(html);

  const totalCount = readNumber(payload, 'totalOfAds');
  if (totalCount === undefined) {
    throw formatChanged('totalOfAds not found');
  }
  const currentPage = readNumber(payload, 'pageIndex') ?? 1;
  const pageSize = readNumber(payload, 'pageSize') || 50;
  const query = payload.match(/"topazioQuery":"((?:[^"\\]|\\.)*)"/)?.[1];
  if (query === undefined) throw formatChanged('topazioQuery not found');
  const appliedQuery = decode(query);

  const listings = (totalCount === 0 ? [] : resultAds(payload))
    .map(toListing)
    .filter(listing => listing !== undefined);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  if (totalCount > 0 && currentPage <= totalPages && listings.length === 0) {
    throw formatChanged(`${totalCount} results reported but none parsed`);
  }

  return {
    result: {
      listings,
      totalCount,
      currentPage,
      totalPages,
      hasNextPage: currentPage < totalPages,
    },
    appliedQuery,
  };
}
