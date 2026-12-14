import { describe, expect, it } from 'vitest';
import { NonRetryableError } from '../base/scraper.interface.js';
import { assertSearchApplied, buildSearchUrl } from './search-url.js';

describe('buildSearchUrl', () => {
  it('searches all of Brazil by default', () =>
    expect(buildSearchUrl({ query: 'bicicleta' })).toBe(
      'https://www.olx.com.br/brasil?q=bicicleta'
    ));
  it('puts category before the state and city', () =>
    expect(buildSearchUrl({ category: 'ciclismo', state: 'SP', city: 'Ribeirão Preto' })).toBe(
      'https://www.olx.com.br/ciclismo/estado-sp/regiao-de-ribeirao-preto/ribeirao-preto'
    ));
  it('uses the category alone without /brasil', () =>
    expect(buildSearchUrl({ category: 'ciclismo', query: 'caloi' })).toBe(
      'https://www.olx.com.br/ciclismo?q=caloi'
    ));
  it('encodes accents and spaces in the query', () =>
    expect(buildSearchUrl({ query: 'fogão 4 bocas' })).toBe(
      'https://www.olx.com.br/brasil?q=fog%C3%A3o+4+bocas'
    ));
  it.each([
    ['date', 'sf=1'],
    ['price-asc', 'sp=1'],
    ['price-desc', 'sp=5'],
  ] as const)('maps sort %s to %s', (sortBy, param) =>
    expect(buildSearchUrl({ query: 'x', sortBy })).toBe(
      `https://www.olx.com.br/brasil?q=x&${param}`
    )
  );
  it('adds price range and page, omitting page 1 and relevance', () => {
    expect(
      buildSearchUrl({ query: 'x', minPrice: 100, maxPrice: 500, page: 2, sortBy: 'relevance' })
    ).toBe('https://www.olx.com.br/brasil?q=x&ps=100&pe=500&o=2');
    expect(buildSearchUrl({ query: 'x', page: 1 })).toBe('https://www.olx.com.br/brasil?q=x');
  });
});

describe('assertSearchApplied', () => {
  const base = 'app=listing-desktop&lim=50&sort=relevance&q=x&o=1';
  it('accepts a matching query', () =>
    expect(() => assertSearchApplied({ query: 'x' }, base)).not.toThrow());
  it('rejects a state the server ignored', () =>
    expect(() => assertSearchApplied({ query: 'x', state: 'SP' }, base)).toThrow(/state SP/));
  it('rejects a city the server widened to the state', () =>
    expect(() =>
      assertSearchApplied({ state: 'SP', city: 'Campinas' }, `${base}&loc_state_id=35`)
    ).toThrow(/city Campinas/));
  it('accepts a city applied as a municipality', () =>
    expect(() =>
      assertSearchApplied(
        { state: 'SP', city: 'Ribeirão Preto' },
        `${base}&loc_municipality_id=3543402`
      )
    ).not.toThrow());
  it('rejects an ignored price range', () =>
    expect(() => assertSearchApplied({ query: 'x', minPrice: 1 }, base)).toThrow(/price/));
  it('rejects a different sort or page', () => {
    expect(() => assertSearchApplied({ query: 'x', sortBy: 'price-desc' }, base)).toThrow(/sort/);
    expect(() => assertSearchApplied({ query: 'x', page: 3 }, base)).toThrow(/page/);
  });
  it('throws NonRetryableError', () =>
    expect(() => assertSearchApplied({ query: 'x', state: 'SP' }, base)).toThrow(
      NonRetryableError
    ));
});
