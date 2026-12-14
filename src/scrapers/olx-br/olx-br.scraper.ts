import type { Browser, Response } from 'playwright';
import { createError, createResult, type Result } from '../../core/types.js';
import { NonRetryableError, PlaywrightScraper } from '../base/scraper.interface.js';
import { parseListingData } from './listing-parser.js';
import { parseSearchPage } from './search-parser.js';
import { assertSearchApplied, buildSearchUrl, OLX_BR_BASE_URL } from './search-url.js';
import type {
  Listing,
  ListingDetailsOptions,
  ListingId,
  ListingSource,
  SearchFilters,
  SearchResult,
} from './types.js';

export class OlxBrScraper
  extends PlaywrightScraper<SearchFilters, SearchResult>
  implements ListingSource
{
  constructor(browser: Browser) {
    super(
      {
        baseUrl: OLX_BR_BASE_URL,
        timeout: 30000,
        retries: 3,
        // olx.com.br answers 403 to headless Chromium's own user agent.
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
        headless: true,
      },
      browser
    );
  }

  validateQuery(query: unknown): query is SearchFilters {
    return typeof query === 'object' && query !== null;
  }

  async scrape(filters: SearchFilters, signal?: AbortSignal): Promise<Result<SearchResult>> {
    try {
      // Built first so a city OLX cannot address fails without loading a page.
      const url = buildSearchUrl(filters);
      return createResult(await this.retryOperation(() => this.search(url, filters, signal)));
    } catch (error) {
      return createError(error instanceof Error ? error : new Error(String(error)));
    }
  }

  async getListingDetails(
    id: ListingId,
    signal?: AbortSignal,
    options: ListingDetailsOptions = {}
  ): Promise<Result<Listing>> {
    try {
      return createResult(await this.retryOperation(() => this.fetchListing(id, signal, options)));
    } catch (error) {
      return createError(error instanceof Error ? error : new Error(String(error)));
    }
  }

  private search(url: string, filters: SearchFilters, signal?: AbortSignal): Promise<SearchResult> {
    return this.withPage(async page => {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
      const html = (await response?.text()) ?? '';
      this.assertNotBlocked(response, html);

      const requested = new URL(url).pathname;
      if (response?.status() === 410) {
        throw new NonRetryableError(
          `olx.com.br does not recognise this category or location: ${requested}`
        );
      }
      this.assertSuccess(response);
      const final = new URL(page.url()).pathname;
      if (final !== requested) {
        throw new NonRetryableError(
          `olx.com.br redirected ${requested} to ${final}: the category or location was not recognised`
        );
      }

      const { result, appliedQuery } = parseSearchPage(html);
      assertSearchApplied(filters, appliedQuery);
      return { ...result, listings: result.listings.slice(0, filters.limit) };
    }, signal);
  }

  private fetchListing(
    id: ListingId,
    signal: AbortSignal | undefined,
    options: ListingDetailsOptions
  ): Promise<Listing> {
    return this.withPage(async page => {
      const response = await page.goto(`${OLX_BR_BASE_URL}/vi/${encodeURIComponent(id)}`, {
        waitUntil: 'domcontentloaded',
      });
      this.assertNotBlocked(response, (await response?.text()) ?? '');

      if (response?.status() === 404 || response?.status() === 410) {
        throw new NonRetryableError(`Listing ${id} not found or no longer available on olx.com.br`);
      }
      this.assertSuccess(response);
      const json = await page
        .$eval('#initial-data', element => element.getAttribute('data-json'))
        .catch(() => null);
      if (!json) {
        throw new NonRetryableError(
          'olx.com.br listing page format changed: #initial-data not found'
        );
      }
      return parseListingData(json, options);
    }, signal);
  }

  /** Server errors are worth another attempt; any other refusal is not. */
  private assertSuccess(response: Response | null): void {
    const status = response?.status() ?? 200;
    if (status < 400) return;
    const message = `olx.com.br answered HTTP ${status}`;
    throw status >= 500 ? new Error(message) : new NonRetryableError(message);
  }

  private assertNotBlocked(response: Response | null, html: string): void {
    const status = response?.status();
    if (
      status === 403 ||
      (status === 503 && html.includes('Just a moment')) ||
      html.includes('cf-error-details')
    ) {
      throw new NonRetryableError('olx.com.br blocked the request (Cloudflare). Try again later.');
    }
  }
}
