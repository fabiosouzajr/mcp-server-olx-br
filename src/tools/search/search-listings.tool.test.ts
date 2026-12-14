import { describe, it, expect, beforeEach, vi } from 'vitest';
import { z } from 'zod';

import { SearchListingsTool } from './search-listings.tool.js';
import {
  createMockSearchResult,
  createSuccessResult,
  createErrorResult,
  assertIsSuccess,
  assertIsError,
} from '../../../tests/utils/test-helpers.js';
import { createMockAbortSignal } from '../../../tests/mocks/mcp.mock.js';
import type { ListingSource, SearchFilters } from '../../scrapers/olx-br/types.js';

describe('SearchListingsTool', () => {
  let searchTool: SearchListingsTool;
  let source: ListingSource;

  beforeEach(() => {
    source = { scrape: vi.fn(), getListingDetails: vi.fn() };
    searchTool = new SearchListingsTool(source);
  });

  describe('Tool properties', () => {
    it('should have correct name and description', () => {
      expect(searchTool.name).toBe('searchListings');
      expect(searchTool.description).toContain('olx.com.br');
      expect(searchTool.inputSchema).toBeDefined();
    });
  });

  describe('Successful search operations', () => {
    it('should execute search with valid minimal arguments', async () => {
      const mockResult = createMockSearchResult();
      (source.scrape as any).mockResolvedValue(createSuccessResult(mockResult));

      const result = await searchTool.execute({
        query: 'iPhone',
      });

      assertIsSuccess(result);
      expect(result.data.listings).toHaveLength(2);
      expect(result.data.totalCount).toBe(2);

      // Verify scraper was called with correct filters
      expect(source.scrape).toHaveBeenCalledWith(
        expect.objectContaining({
          query: 'iPhone',
          page: 1,
          limit: 50,
          sortBy: 'relevance',
        }),
        undefined
      );
    });

    it('should execute search with all arguments', async () => {
      const mockResult = createMockSearchResult();
      (source.scrape as any).mockResolvedValue(createSuccessResult(mockResult));

      const result = await searchTool.execute({
        query: 'Samsung Galaxy',
        category: 'celulares',
        state: 'SP',
        city: 'Campinas',
        minPrice: 100,
        maxPrice: 500,
        page: 2,
        limit: 10,
        sortBy: 'price-asc',
      });

      assertIsSuccess(result);

      const expectedFilters: SearchFilters = {
        query: 'Samsung Galaxy',
        category: 'celulares',
        state: 'SP',
        city: 'Campinas',
        minPrice: 100,
        maxPrice: 500,
        page: 2,
        limit: 10,
        sortBy: 'price-asc',
      };

      expect(source.scrape).toHaveBeenCalledWith(expectedFilters, undefined);
    });

    it('should execute search with category only', async () => {
      const mockResult = createMockSearchResult();
      (source.scrape as any).mockResolvedValue(createSuccessResult(mockResult));

      const result = await searchTool.execute({
        category: 'ciclismo',
      });

      assertIsSuccess(result);
      expect(source.scrape).toHaveBeenCalledWith(
        expect.objectContaining({
          category: 'ciclismo',
        }),
        undefined
      );
    });

    it('should execute search with state only', async () => {
      const mockResult = createMockSearchResult();
      (source.scrape as any).mockResolvedValue(createSuccessResult(mockResult));

      const result = await searchTool.execute({
        state: 'RJ',
      });

      assertIsSuccess(result);
      expect(source.scrape).toHaveBeenCalledWith(
        expect.objectContaining({
          state: 'RJ',
        }),
        undefined
      );
    });

    it('should use default values for optional parameters', async () => {
      const mockResult = createMockSearchResult();
      (source.scrape as any).mockResolvedValue(createSuccessResult(mockResult));

      const result = await searchTool.execute({
        query: 'test',
      });

      assertIsSuccess(result);
      expect(source.scrape).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          limit: 50,
          sortBy: 'relevance',
        }),
        undefined
      );
    });
  });

  describe('Abort signal handling', () => {
    it('should pass abort signal to scraper', async () => {
      const mockResult = createMockSearchResult();
      (source.scrape as any).mockResolvedValue(createSuccessResult(mockResult));

      const abortSignal = createMockAbortSignal(false);

      await searchTool.execute({ query: 'test' }, abortSignal);

      expect(source.scrape).toHaveBeenCalledWith(expect.any(Object), abortSignal);
    });

    it('should handle pre-aborted signal', async () => {
      const abortSignal = createMockAbortSignal(true);

      const result = await searchTool.execute({ query: 'test' }, abortSignal);

      assertIsError(result);
      expect(result.error.message).toBe('Operation cancelled');
    });
  });

  describe('Error handling', () => {
    it('should handle scraper errors', async () => {
      const errorMessage = 'Network connection failed';
      (source.scrape as any).mockResolvedValue(createErrorResult(errorMessage));

      const result = await searchTool.execute({
        query: 'test',
      });

      assertIsError(result);
      expect(result.error.message).toBe(errorMessage);
    });

    it('should handle scraper exceptions', async () => {
      const error = new Error('Unexpected scraper error');
      (source.scrape as any).mockRejectedValue(error);

      const result = await searchTool.execute({
        query: 'test',
      });

      assertIsError(result);
      expect(result.error.message).toBe('Unexpected scraper error');
    });
  });

  describe('Input validation', () => {
    it('should reject invalid query length', async () => {
      const result = await searchTool.execute({
        query: '', // Empty string
      });

      assertIsError(result);
      expect(result.error.message).toContain('Validation error');
      expect(result.error.message).toContain('query');
    });

    it('should reject query that is too long', async () => {
      const result = await searchTool.execute({
        query: 'a'.repeat(101), // Too long
      });

      assertIsError(result);
      expect(result.error.message).toContain('Validation error');
    });

    it('should reject negative prices', async () => {
      const result = await searchTool.execute({
        query: 'test',
        minPrice: -10,
      });

      assertIsError(result);
      expect(result.error.message).toContain('Validation error');
      expect(result.error.message).toContain('minPrice');
    });

    it('should reject invalid page numbers', async () => {
      const result = await searchTool.execute({
        query: 'test',
        page: 0,
      });

      assertIsError(result);
      expect(result.error.message).toContain('Validation error');
      expect(result.error.message).toContain('page');
    });

    it('should reject invalid limit values', async () => {
      const result = await searchTool.execute({
        query: 'test',
        limit: 0,
      });

      assertIsError(result);
      expect(result.error.message).toContain('Validation error');
      expect(result.error.message).toContain('limit');
    });

    it('should reject limit that is too high', async () => {
      const result = await searchTool.execute({
        query: 'test',
        limit: 51,
      });

      assertIsError(result);
      expect(result.error.message).toContain('Validation error');
      expect(result.error.message).toContain('limit');
    });

    it('should reject invalid sort options', async () => {
      const result = await searchTool.execute({
        query: 'test',
        sortBy: 'invalid-sort' as any,
      });

      assertIsError(result);
      expect(result.error.message).toContain('Validation error');
      expect(result.error.message).toContain('sortBy');
    });

    it('should reject when maxPrice is less than minPrice', async () => {
      const result = await searchTool.execute({
        query: 'test',
        minPrice: 200,
        maxPrice: 100,
      });

      assertIsError(result);
      expect(result.error.message).toContain(
        'Max price must be greater than or equal to min price'
      );
    });

    it('should accept when maxPrice equals minPrice', async () => {
      const mockResult = createMockSearchResult();
      (source.scrape as any).mockResolvedValue(createSuccessResult(mockResult));

      const result = await searchTool.execute({
        query: 'test',
        minPrice: 100,
        maxPrice: 100,
      });

      assertIsSuccess(result);
    });

    it('should reject when no search criteria provided', async () => {
      const result = await searchTool.execute({
        page: 1,
        limit: 10,
      });

      assertIsError(result);
      expect(result.error.message).toContain(
        'At least one of query, category, or state must be provided'
      );
    });
  });

  describe('Integration scenarios', () => {
    it('should handle concurrent searches', async () => {
      const mockResult = createMockSearchResult();
      (source.scrape as any).mockResolvedValue(createSuccessResult(mockResult));

      const requests = Array.from({ length: 10 }, (_, i) =>
        searchTool.execute({ query: `search${i}` })
      );

      const results = await Promise.all(requests);

      results.forEach(result => {
        assertIsSuccess(result);
        expect(result.data.listings).toHaveLength(2);
      });

      expect(source.scrape).toHaveBeenCalledTimes(10);
    });

    it('should handle large search results', async () => {
      const largeResult = createMockSearchResult({
        listings: Array.from({ length: 50 }, (_, i) => ({
          id: `listing-${i}` as any,
          title: `Title ${i}`,
          url: `https://www.olx.com.br/vi/${i}`,
        })),
        totalCount: 1000,
        totalPages: 20,
        hasNextPage: true,
      });

      (source.scrape as any).mockResolvedValue(createSuccessResult(largeResult));

      const result = await searchTool.execute({
        query: 'popular search',
        limit: 50,
      });

      assertIsSuccess(result);
      expect(result.data.listings).toHaveLength(50);
      expect(result.data.totalCount).toBe(1000);
      expect(result.data.hasNextPage).toBe(true);
    });

    it('should handle empty search results', async () => {
      const emptyResult = createMockSearchResult({
        listings: [],
        totalCount: 0,
        totalPages: 1,
        hasNextPage: false,
      });

      (source.scrape as any).mockResolvedValue(createSuccessResult(emptyResult));

      const result = await searchTool.execute({
        query: 'nonexistent item xyz',
      });

      assertIsSuccess(result);
      expect(result.data.listings).toHaveLength(0);
      expect(result.data.totalCount).toBe(0);
      expect(result.data.hasNextPage).toBe(false);
    });
  });

  describe('Brazilian filters', () => {
    beforeEach(() => {
      vi.mocked(source.scrape).mockResolvedValue(createSuccessResult(createMockSearchResult()));
    });

    it('passes Brazilian filters to the source', async () => {
      await searchTool.execute({
        query: 'bicicleta',
        state: 'SP',
        city: 'Ribeirão Preto',
        sortBy: 'price-desc',
      });

      expect(source.scrape).toHaveBeenCalledWith(
        expect.objectContaining({
          state: 'SP',
          city: 'Ribeirão Preto',
          sortBy: 'price-desc',
          page: 1,
          limit: 50,
        }),
        undefined
      );
    });

    it('rejects a city without a state', async () => {
      const result = await searchTool.execute({ query: 'x', city: 'Campinas' });
      assertIsError(result);
      expect(result.error.message).toContain('city requires state');
    });

    it('rejects an unknown state', async () => {
      expect((await searchTool.execute({ query: 'x', state: 'XX' as any })).success).toBe(false);
    });

    it('rejects a category that is not a slug', async () => {
      expect((await searchTool.execute({ category: '../vi' })).success).toBe(false);
    });

    it('accepts a state as the only criterion', async () => {
      expect((await searchTool.execute({ state: 'RJ' })).success).toBe(true);
    });

    it('tells the model what a city may be', () => {
      expect(JSON.stringify(z.toJSONSchema(searchTool.inputSchema, { io: 'input' }))).toContain(
        'Zones and neighbourhoods are not supported'
      );
    });
  });
});
