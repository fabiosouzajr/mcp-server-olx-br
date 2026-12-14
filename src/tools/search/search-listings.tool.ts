import { BaseTool } from '../base/base-tool.js';
import {
  SearchListingsArgsSchema,
  SearchListingsArgs,
} from '../../validation/schemas/listing.schema.js';
import type { ListingSource, SearchResult } from '../../scrapers/olx-br/types.js';

export class SearchListingsTool extends BaseTool<SearchListingsArgs, SearchResult> {
  readonly name = 'searchListings';
  readonly description =
    'Search for listings on OLX Brasil (olx.com.br) by words, category, state, city and price range';
  readonly inputSchema = SearchListingsArgsSchema;

  constructor(private readonly source: ListingSource) {
    super();
  }

  protected async executeImpl(
    args: SearchListingsArgs,
    signal?: AbortSignal
  ): Promise<SearchResult> {
    const result = await this.source.scrape(args, signal);

    if (!result.success) {
      throw result.error;
    }

    return result.data;
  }
}
