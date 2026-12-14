import { z } from 'zod';
import { UFS } from '../../scrapers/olx-br/types.js';

export const SearchListingsArgsSchema = z
  .object({
    query: z.string().min(1).max(100).optional().describe('Words to search for, in Portuguese'),
    category: z
      .string()
      .max(60)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'category must be an OLX slug such as "ciclismo"')
      .optional()
      .describe('olx.com.br category slug, e.g. "ciclismo" or "celulares"'),
    state: z.enum(UFS).optional().describe('Brazilian state code (UF), e.g. "SP"'),
    city: z
      .string()
      .min(2)
      .max(60)
      .optional()
      .describe(
        'City name, e.g. "Ribeirão Preto"; requires state. Zones and neighbourhoods are not supported.'
      ),
    minPrice: z.number().int().min(0).optional().describe('Lowest price in reais'),
    maxPrice: z.number().int().min(0).optional().describe('Highest price in reais'),
    page: z.number().int().min(1).default(1).describe('Results page; a page holds 50 listings'),
    limit: z.number().int().min(1).max(50).default(50).describe('Most listings to return'),
    sortBy: z
      .enum(['relevance', 'date', 'price-asc', 'price-desc'])
      .default('relevance')
      .describe('Order of the results; "date" is newest first'),
  })
  .refine(
    data =>
      data.minPrice === undefined || data.maxPrice === undefined || data.maxPrice >= data.minPrice,
    { message: 'Max price must be greater than or equal to min price', path: ['maxPrice'] }
  )
  .refine(data => !data.city || data.state, {
    message: 'city requires state',
    path: ['city'],
  })
  .refine(data => data.query || data.category || data.state, {
    message: 'At least one of query, category, or state must be provided',
    path: ['query'],
  });

export type SearchListingsArgs = z.infer<typeof SearchListingsArgsSchema>;

export const GetListingDetailsArgsSchema = z.object({
  listingId: z
    .string()
    .regex(/^\d{1,15}$/, 'listingId must be the numeric id of an olx.com.br listing')
    .describe('Numeric listing id, as returned by searchListings'),
  includeImages: z.boolean().default(true),
  includeSellerInfo: z.boolean().default(true),
});

export type GetListingDetailsArgs = z.infer<typeof GetListingDetailsArgsSchema>;
