import { BaseTool } from '../base/base-tool.js';
import {
  GetListingDetailsArgsSchema,
  GetListingDetailsArgs,
} from '../../validation/schemas/listing.schema.js';
import type { Listing, ListingId, ListingSource } from '../../scrapers/olx-br/types.js';

export class GetListingDetailsTool extends BaseTool<GetListingDetailsArgs, Listing> {
  readonly name = 'getListingDetails';
  readonly description =
    'Get detailed information about a listing on OLX Brasil (olx.com.br): description, attributes, seller and images';
  readonly inputSchema = GetListingDetailsArgsSchema;

  constructor(private readonly source: ListingSource) {
    super();
  }

  protected async executeImpl(args: GetListingDetailsArgs, signal?: AbortSignal): Promise<Listing> {
    const result = await this.source.getListingDetails(args.listingId as ListingId, signal, {
      includeImages: args.includeImages,
      includeSellerInfo: args.includeSellerInfo,
    });

    if (!result.success) {
      throw result.error;
    }

    return result.data;
  }
}
