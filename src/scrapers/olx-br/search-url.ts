import { NonRetryableError } from '../base/scraper.interface.js';
import { resolveCity } from './locations.js';
import type { SearchFilters, SortOrder } from './types.js';

export const OLX_BR_BASE_URL = 'https://www.olx.com.br';

const SORT_PARAMS: Readonly<Record<SortOrder, readonly [string, string] | undefined>> = {
  relevance: undefined,
  date: ['sf', '1'],
  'price-asc': ['sp', '1'],
  'price-desc': ['sp', '5'],
};

/** What the server reports as `sort` for each order it applied. */
const APPLIED_SORT: Readonly<Record<SortOrder, string>> = {
  relevance: 'relevance',
  date: 'date',
  'price-asc': 'price',
  'price-desc': 'biggest_price',
};

export function buildSearchUrl(filters: SearchFilters): string {
  const { category, state, city, query, minPrice, maxPrice, page, sortBy } = filters;

  const segments = [
    category,
    state ? `estado-${state.toLowerCase()}` : undefined,
    state && city ? resolveCity(state, city) : undefined,
  ].filter(Boolean);
  const url = new URL(`/${segments.join('/') || 'brasil'}`, OLX_BR_BASE_URL);

  if (query) url.searchParams.set('q', query);
  if (minPrice !== undefined) url.searchParams.set('ps', String(minPrice));
  if (maxPrice !== undefined) url.searchParams.set('pe', String(maxPrice));
  const sort = SORT_PARAMS[sortBy ?? 'relevance'];
  if (sort) url.searchParams.set(...(sort as [string, string]));
  if (page !== undefined && page > 1) url.searchParams.set('o', String(page));

  return url.toString();
}

/**
 * OLX silently drops parts of a URL it does not understand, which widens the
 * search. `appliedQuery` is the server's own account of what it applied.
 */
export function assertSearchApplied(filters: SearchFilters, appliedQuery: string): void {
  const applied = new URLSearchParams(appliedQuery);
  const check = (ok: boolean, what: string, advice = ''): void => {
    if (!ok) {
      throw new NonRetryableError(
        `olx.com.br ignored the ${what} filter (applied: ${appliedQuery})${advice}`
      );
    }
  };

  if (filters.city) {
    check(
      applied.has('loc_municipality_id'),
      `city ${filters.city}`,
      ': search the whole state instead'
    );
  } else if (filters.state) {
    check(applied.has('loc_state_id'), `state ${filters.state}`);
  }
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    check(applied.has('price'), 'price');
  }
  const sortBy = filters.sortBy ?? 'relevance';
  check(applied.get('sort') === APPLIED_SORT[sortBy], `sort ${sortBy}`);
  const page = filters.page ?? 1;
  check(applied.get('o') === String(page), `page ${page}`);
}
