import { describe, expect, it } from 'vitest';
import { searchAd, searchPageHtml } from '../../../tests/fixtures/olx-br.js';
import { NonRetryableError } from '../base/scraper.interface.js';
import { parseSearchPage } from './search-parser.js';

describe('parseSearchPage', () => {
  it('maps ads to listings', () => {
    const { result, appliedQuery } = parseSearchPage(
      searchPageHtml({
        ads: [searchAd()],
        totalOfAds: 1,
        topazioQuery: 'sort=relevance&q=bicicleta&o=1',
      })
    );
    expect(result.listings[0]).toEqual({
      id: '1489436908',
      title: 'BICICLETA ARO 26 CALOI ALUMÍNIO',
      price: 'R$ 580',
      location: 'Jardim Botânico, Ribeirão Preto - SP',
      category: 'Ciclismo',
      imageUrl: 'https://img.olx.com.br/images/34/342635501022878.jpg',
      url: 'https://sp.olx.com.br/regiao-de-ribeirao-preto/ciclismo/bicicleta-aro-26-caloi-aluminio-1489436908',
      publishedAt: new Date(1796994363 * 1000),
    });
    expect(appliedQuery).toBe('sort=relevance&q=bicicleta&o=1');
  });

  it('skips advertising slots and ads without a url', () => {
    const html = searchPageHtml({
      ads: [{ advertisingId: 'slot-1' }, searchAd({ url: undefined }), searchAd({ listId: 2 })],
      totalOfAds: 2,
    });
    expect(parseSearchPage(html).result.listings.map(l => l.id)).toEqual(['2']);
  });

  it('leaves price undefined when the ad shows none', () => {
    expect(
      parseSearchPage(searchPageHtml({ ads: [searchAd({ priceValue: '' })], totalOfAds: 1 })).result
        .listings[0]?.price
    ).toBeUndefined();
  });

  it('computes pagination from totals', () => {
    const { result } = parseSearchPage(
      searchPageHtml({ ads: [searchAd()], totalOfAds: 120, pageIndex: 2, pageSize: 50 })
    );
    expect(result).toMatchObject({
      totalCount: 120,
      currentPage: 2,
      totalPages: 3,
      hasNextPage: true,
    });
  });

  it('returns an empty result for a search with no matches', () => {
    expect(parseSearchPage(searchPageHtml({ ads: [], totalOfAds: 0 })).result).toEqual({
      listings: [],
      totalCount: 0,
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false,
    });
  });

  it('returns no listings past the last page', () => {
    expect(
      parseSearchPage(searchPageHtml({ ads: [], totalOfAds: 10, pageIndex: 3 })).result.listings
    ).toEqual([]);
  });

  it('fails loudly when the streamed data is missing', () => {
    expect(() => parseSearchPage('<html><body></body></html>')).toThrow(
      /search page format changed.*totalOfAds/
    );
  });

  it('fails loudly when results exist but no ads were found', () => {
    expect(() => parseSearchPage(searchPageHtml({ ads: [], totalOfAds: 70206 }))).toThrow(
      NonRetryableError
    );
  });

  it('names the marker when OLX stops saying what it applied', () => {
    const html = searchPageHtml({ ads: [searchAd()], totalOfAds: 1 }).replaceAll(
      'topazioQuery',
      'renamedQuery'
    );
    expect(() => parseSearchPage(html)).toThrow(/search page format changed.*topazioQuery/);
  });

  it('reports unreadable streamed data as a format change, not to be retried', () => {
    const html = '<script>self.__next_f.push([1,"bad \\x escape"])</script>';
    expect(() => parseSearchPage(html)).toThrow(NonRetryableError);
    expect(() => parseSearchPage(html)).toThrow(/search page format changed/);
  });

  const featured = [3, 4, 5].map(listId => searchAd({ listId }));
  it('does not mistake featured ads for the results', () => {
    const html = searchPageHtml({
      ads: [searchAd({ listId: 1 })],
      totalOfAds: 1,
      featuredAds: featured,
    });
    expect(parseSearchPage(html).result.listings.map(l => l.id)).toEqual(['1']);
  });

  it('returns nothing for a search with no matches even with featured ads', () => {
    const html = searchPageHtml({ ads: [], totalOfAds: 0, featuredAds: featured });
    expect(parseSearchPage(html).result.listings).toEqual([]);
  });
});
