import type { Brand, Result } from '../../core/types.js';

export const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const;

export type Uf = (typeof UFS)[number];

export type SortOrder = 'relevance' | 'date' | 'price-asc' | 'price-desc';

export type ListingId = Brand<string, 'ListingId'>;

export interface SearchFilters {
  readonly query?: string | undefined;
  readonly category?: string | undefined;
  readonly state?: Uf | undefined;
  /** A plain city name such as "Ribeirão Preto"; needs `state`. */
  readonly city?: string | undefined;
  readonly minPrice?: number | undefined;
  readonly maxPrice?: number | undefined;
  readonly page?: number | undefined;
  readonly limit?: number | undefined;
  readonly sortBy?: SortOrder | undefined;
}

export interface Listing {
  readonly id: ListingId;
  readonly title: string;
  readonly url: string;
  readonly price?: string | undefined;
  readonly location?: string | undefined;
  readonly category?: string | undefined;
  readonly imageUrl?: string | undefined;
  readonly images?: readonly string[] | undefined;
  readonly publishedAt?: Date | undefined;
  readonly description?: string | undefined;
  readonly seller?:
    { readonly name?: string | undefined; readonly professional: boolean } | undefined;
  readonly attributes?:
    ReadonlyArray<{ readonly label: string; readonly value: string }> | undefined;
}

export interface SearchResult {
  readonly listings: Listing[];
  readonly totalCount: number;
  readonly currentPage: number;
  readonly totalPages: number;
  readonly hasNextPage: boolean;
}

/** `false` leaves that part out of the listing; omitted means include. */
export interface ListingDetailsOptions {
  readonly includeImages?: boolean | undefined;
  readonly includeSellerInfo?: boolean | undefined;
}

export interface ListingSource {
  scrape(filters: SearchFilters, signal?: AbortSignal): Promise<Result<SearchResult>>;
  getListingDetails(
    id: ListingId,
    signal?: AbortSignal,
    options?: ListingDetailsOptions
  ): Promise<Result<Listing>>;
}
