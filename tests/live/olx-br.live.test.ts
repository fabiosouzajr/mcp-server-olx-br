import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OlxBrScraper } from '../../src/scrapers/olx-br/olx-br.scraper.js';

describe('olx.com.br (live)', () => {
  let browser: Browser;
  let scraper: OlxBrScraper;

  beforeAll(async () => {
    browser = await chromium.launch();
    scraper = new OlxBrScraper(browser);
  });

  afterAll(async () => {
    await browser?.close();
  });

  it('searches and opens a listing on olx.com.br', async () => {
    const search = await scraper.scrape({
      query: 'bicicleta',
      state: 'SP',
      city: 'Ribeirão Preto',
      sortBy: 'date',
      limit: 3,
    });
    if (!search.success) throw search.error;
    expect(search.data.totalCount).toBeGreaterThan(0);
    expect(search.data.listings).toHaveLength(3);
    const first = search.data.listings[0]!;
    expect(first.url).toMatch(/^https:\/\/\w{2}\.olx\.com\.br\/.+-\d+$/);

    await new Promise(resolve => setTimeout(resolve, 5000)); // one request every few seconds
    const details = await scraper.getListingDetails(first.id);
    if (!details.success) throw details.error;
    expect(details.data.title).toBeTruthy();
  });
});
