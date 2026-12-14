import type { Browser } from 'playwright';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listingDataJson, searchAd, searchPageHtml } from '../../../tests/fixtures/olx-br.js';
import { OlxBrScraper } from './olx-br.scraper.js';
import type { ListingId } from './types.js';

const page = {
  goto: vi.fn(),
  url: vi.fn(),
  $eval: vi.fn(),
  setDefaultTimeout: vi.fn(),
  close: vi.fn(),
};
const browser = { newPage: vi.fn() };
const scraper = new OlxBrScraper(browser as unknown as Browser);

const APPLIED = 'sort=relevance&q=x&o=1';
const ID = '1489436908' as ListingId;

const respond = (status: number, html = '') => ({ status: () => status, text: async () => html });
const searchResponse = (topazioQuery = APPLIED, ads = [searchAd()]) =>
  respond(200, searchPageHtml({ ads, totalOfAds: ads.length, topazioQuery }));

const errorOf = (result: { success: boolean; error?: Error }): string => {
  expect(result.success).toBe(false);
  return result.error?.message ?? '';
};

describe('OlxBrScraper', () => {
  beforeEach(() => {
    let current = '';
    browser.newPage.mockImplementation(async () => page);
    page.goto.mockImplementation(async (url: string) => {
      current = url;
      return searchResponse();
    });
    page.url.mockImplementation(() => current);
    page.close.mockImplementation(async () => {});
  });

  afterEach(() => vi.useRealTimers());

  const respondWith = (response: ReturnType<typeof respond>, finalUrl?: string) => {
    page.goto.mockResolvedValue(response);
    if (finalUrl) page.url.mockReturnValue(finalUrl);
  };

  it('returns parsed listings capped at limit', async () => {
    const ads = [1, 2, 3].map(listId => searchAd({ listId }));
    page.goto.mockResolvedValue(searchResponse(APPLIED, ads));
    page.url.mockReturnValue('https://www.olx.com.br/brasil?q=x');

    const result = await scraper.scrape({ query: 'x', limit: 2 });

    expect(result.success && result.data.listings.map(l => l.id)).toEqual(['1', '2']);
    expect(page.goto).toHaveBeenCalledWith('https://www.olx.com.br/brasil?q=x', {
      waitUntil: 'domcontentloaded',
    });
    expect(page.close).toHaveBeenCalled();
  });

  it('sends a desktop browser user agent', async () => {
    await scraper.scrape({ query: 'x' });
    expect(browser.newPage).toHaveBeenCalledWith({
      userAgent: expect.stringMatching(/Macintosh.*Chrome\//),
    });
  });

  it.each([
    ['status 403', respond(403)],
    ['a challenge page', respond(503, '<title>Just a moment...</title>')],
    ['an error page', respond(200, '<div id="cf-error-details"></div>')],
  ])('reports a Cloudflare block (%s) without retrying', async (_name, response) => {
    respondWith(response);
    expect(errorOf(await scraper.scrape({ query: 'x' }))).toMatch(/blocked/);
    expect(page.goto).toHaveBeenCalledTimes(1);
  });

  it('reports an unrecognised category', async () => {
    respondWith(respond(200), 'https://www.olx.com.br/');
    expect(errorOf(await scraper.scrape({ category: 'naoexiste' }))).toMatch(
      /redirected \/naoexiste to \//
    );
    expect(page.goto).toHaveBeenCalledTimes(1);
  });

  it('reports an unrecognised location', async () => {
    respondWith(respond(410));
    expect(errorOf(await scraper.scrape({ state: 'SP' }))).toMatch(
      /does not recognise this category or location: \/estado-sp/
    );
    expect(page.goto).toHaveBeenCalledTimes(1);
  });

  it('reports a filter OLX ignored', async () => {
    expect(errorOf(await scraper.scrape({ query: 'x', state: 'SP' }))).toMatch(/state SP/);
    expect(page.goto).toHaveBeenCalledTimes(1);
  });

  it('suggests the state when OLX ignores a city', async () => {
    expect(errorOf(await scraper.scrape({ state: 'SP', city: 'Campinas' }))).toMatch(
      /city Campinas.*search the whole state instead/
    );
  });

  it('fails on an unknown city before loading a page', async () => {
    expect(errorOf(await scraper.scrape({ state: 'SP', city: 'Atlantis' }))).toMatch(
      /unknown city/
    );
    expect(page.goto).not.toHaveBeenCalled();
  });

  it('retries a timeout', async () => {
    vi.useFakeTimers();
    page.goto.mockRejectedValueOnce(new Error('Timeout'));

    const pending = scraper.scrape({ query: 'x' });
    await vi.advanceTimersByTimeAsync(1000);

    expect((await pending).success).toBe(true);
    expect(page.goto).toHaveBeenCalledTimes(2);
  });

  it('fetches details through /vi/<id>', async () => {
    respondWith(respond(200));
    page.$eval.mockResolvedValue(listingDataJson());

    const result = await scraper.getListingDetails(ID);

    expect(result.success && result.data.title).toBe('BICICLETA ARO 26 CALOI ALUMÍNIO');
    expect(page.goto).toHaveBeenCalledWith('https://www.olx.com.br/vi/1489436908', {
      waitUntil: 'domcontentloaded',
    });
  });

  it.each([404, 410])('reports a removed listing (%i)', async status => {
    respondWith(respond(status));
    expect(errorOf(await scraper.getListingDetails(ID))).toMatch(
      /1489436908 not found or no longer available/
    );
    expect(page.goto).toHaveBeenCalledTimes(1);
  });

  it('reports a block on a listing page', async () => {
    respondWith(respond(403));
    expect(errorOf(await scraper.getListingDetails(ID))).toMatch(/blocked/);
    expect(page.goto).toHaveBeenCalledTimes(1);
  });

  it('reports a changed listing page', async () => {
    respondWith(respond(200));
    page.$eval.mockRejectedValue(new Error('no element'));
    expect(errorOf(await scraper.getListingDetails(ID))).toMatch(/format changed/);
    expect(page.goto).toHaveBeenCalledTimes(1);
  });

  it('names the HTTP status instead of blaming the page format', async () => {
    respondWith(respond(429));
    expect(errorOf(await scraper.scrape({ query: 'x' }))).toMatch(/answered HTTP 429/);
    expect(errorOf(await scraper.getListingDetails(ID))).toMatch(/answered HTTP 429/);
    expect(page.goto).toHaveBeenCalledTimes(2);
  });

  it('retries a server error', async () => {
    vi.useFakeTimers();
    let current = '';
    page.goto.mockImplementationOnce(async (url: string) => {
      current = url;
      return respond(502);
    });
    page.goto.mockImplementationOnce(async (url: string) => {
      current = url;
      return searchResponse();
    });
    page.url.mockImplementation(() => current);

    const pending = scraper.scrape({ query: 'x' });
    await vi.advanceTimersByTimeAsync(1000);

    expect((await pending).success).toBe(true);
    expect(page.goto).toHaveBeenCalledTimes(2);
  });
});
