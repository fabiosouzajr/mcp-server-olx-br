import { describe, it, expect, beforeEach, vi } from 'vitest';

import { GetListingDetailsTool } from './get-listing-details.tool.js';
import {
  createMockListing,
  createSuccessResult,
  createErrorResult,
  assertIsSuccess,
  assertIsError,
} from '../../../tests/utils/test-helpers.js';
import { createMockAbortSignal } from '../../../tests/mocks/mcp.mock.js';
import type { ListingId, ListingSource } from '../../scrapers/olx-br/types.js';

describe('GetListingDetailsTool', () => {
  let detailsTool: GetListingDetailsTool;
  let source: ListingSource;

  beforeEach(() => {
    source = { scrape: vi.fn(), getListingDetails: vi.fn() };
    detailsTool = new GetListingDetailsTool(source);
  });

  describe('Tool properties', () => {
    it('should have correct name and description', () => {
      expect(detailsTool.name).toBe('getListingDetails');
      expect(detailsTool.description).toContain('olx.com.br');
      expect(detailsTool.inputSchema).toBeDefined();
    });
  });

  describe('Successful detail retrieval', () => {
    it('should get listing details with minimal arguments', async () => {
      const mockListing = createMockListing({
        id: '1001' as ListingId,
        title: 'iPhone 13 Pro Max',
        description: 'Excellent condition iPhone',
        price: 'R$ 800',
      });

      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(mockListing));

      const result = await detailsTool.execute({
        listingId: '1001',
      });

      assertIsSuccess(result);
      expect(result.data.id).toBe('1001');
      expect(result.data.title).toBe('iPhone 13 Pro Max');
      expect(result.data.description).toBe('Excellent condition iPhone');
      expect(result.data.price).toBe('R$ 800');

      // Verify scraper was called with schema defaults applied
      expect(source.getListingDetails).toHaveBeenCalledWith('1001', undefined, {
        includeImages: true,
        includeSellerInfo: true,
      });
    });

    it('should handle all input arguments', async () => {
      const mockListing = createMockListing();
      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(mockListing));

      const result = await detailsTool.execute({
        listingId: '1002',
        includeImages: true,
        includeSellerInfo: false,
      });

      assertIsSuccess(result);
      // Both flags are forwarded verbatim to the scraper
      expect(source.getListingDetails).toHaveBeenCalledWith('1002', undefined, {
        includeImages: true,
        includeSellerInfo: false,
      });
    });

    it('should use default values for optional parameters', async () => {
      const mockListing = createMockListing();
      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(mockListing));

      const result = await detailsTool.execute({
        listingId: '1003',
        // includeImages defaults to true
        // includeSellerInfo defaults to true
      });

      assertIsSuccess(result);
      expect(source.getListingDetails).toHaveBeenCalledWith('1003', undefined, {
        includeImages: true,
        includeSellerInfo: true,
      });
    });

    it('should return complete listing information', async () => {
      const completeListing = createMockListing({
        id: '1004' as ListingId,
        title: 'Complete Listing',
        description: 'Full description with all details',
        price: 'R$ 1.500',
        location: 'Centro, Campinas - SP',
        category: 'Electronics',
        imageUrl: 'https://example.com/image.jpg',
        url: 'https://www.olx.com.br/vi/1004',
        publishedAt: new Date('2023-01-15'),
        seller: { name: 'Trusted Seller', professional: true },
      });

      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(completeListing));

      const result = await detailsTool.execute({
        listingId: '1004',
      });

      assertIsSuccess(result);
      expect(result.data).toEqual(completeListing);
      expect(result.data.seller?.name).toBe('Trusted Seller');
      expect(result.data.seller?.professional).toBe(true);
    });
  });

  describe('Abort signal handling', () => {
    it('should pass abort signal to scraper', async () => {
      const mockListing = createMockListing();
      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(mockListing));

      const abortSignal = createMockAbortSignal(false);

      await detailsTool.execute({ listingId: '1005' }, abortSignal);

      expect(source.getListingDetails).toHaveBeenCalledWith('1005', abortSignal, {
        includeImages: true,
        includeSellerInfo: true,
      });
    });

    it('should handle pre-aborted signal', async () => {
      const abortSignal = createMockAbortSignal(true);

      const result = await detailsTool.execute({ listingId: '1005' }, abortSignal);

      assertIsError(result);
      expect(result.error.message).toBe('Operation cancelled');
    });
  });

  describe('Error handling', () => {
    it('should handle scraper errors', async () => {
      const errorMessage = 'Listing not found';
      (source.getListingDetails as any).mockResolvedValue(createErrorResult(errorMessage));

      const result = await detailsTool.execute({
        listingId: '1006',
      });

      assertIsError(result);
      expect(result.error.message).toBe(errorMessage);
    });

    it('should handle network errors', async () => {
      const errorMessage = 'Network connection timeout';
      (source.getListingDetails as any).mockResolvedValue(createErrorResult(errorMessage));

      const result = await detailsTool.execute({
        listingId: '1007',
      });

      assertIsError(result);
      expect(result.error.message).toBe(errorMessage);
    });

    it('should handle scraper exceptions', async () => {
      const error = new Error('Unexpected scraper error');
      (source.getListingDetails as any).mockRejectedValue(error);

      const result = await detailsTool.execute({
        listingId: '1008',
      });

      assertIsError(result);
      expect(result.error.message).toBe('Unexpected scraper error');
    });

    it('should handle listing parsing errors', async () => {
      const error = new Error('Failed to parse listing content');
      (source.getListingDetails as any).mockResolvedValue(createErrorResult(error));

      const result = await detailsTool.execute({
        listingId: '1009',
      });

      assertIsError(result);
      expect(result.error.message).toBe('Failed to parse listing content');
    });
  });

  describe('Input validation', () => {
    it('should reject empty listing ID', async () => {
      const result = await detailsTool.execute({
        listingId: '',
      });

      assertIsError(result);
      expect(result.error.message).toContain('Validation error');
      expect(result.error.message).toContain('listingId');
    });

    it('should reject missing listing ID', async () => {
      // @ts-expect-error Testing invalid input
      const result = await detailsTool.execute({});

      assertIsError(result);
      expect(result.error.message).toContain('Validation error');
    });

    it('should reject non-string listing ID', async () => {
      // @ts-expect-error Testing invalid input
      const result = await detailsTool.execute({
        listingId: 123,
      });

      assertIsError(result);
      expect(result.error.message).toContain('Validation error');
      expect(result.error.message).toContain('expected string');
    });

    it('should validate boolean flags correctly', async () => {
      const mockListing = createMockListing();
      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(mockListing));

      // Valid boolean values
      const result = await detailsTool.execute({
        listingId: '1010',
        includeImages: true,
        includeSellerInfo: false,
      });

      assertIsSuccess(result);

      // Invalid boolean value
      // @ts-expect-error Testing invalid input
      const result2 = await detailsTool.execute({
        listingId: '1005',
        includeImages: 'yes',
      });

      assertIsError(result2);
      expect(result2.error.message).toContain('Validation error');
    });
  });

  describe('ListingId type conversion', () => {
    it('should convert string to ListingId type', async () => {
      const mockListing = createMockListing();
      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(mockListing));

      await detailsTool.execute({
        listingId: '1011',
      });

      const [listingIdParam] = (source.getListingDetails as any).mock.calls[0];

      // The ID should be passed as-is to the scraper
      expect(listingIdParam).toBe('1011');
      expect(typeof listingIdParam).toBe('string');
    });

    it('rejects a non-numeric listing id', async () => {
      for (const listingId of ['ABC123', '12-3', '../1', '1234567890123456']) {
        const result = await detailsTool.execute({ listingId });
        assertIsError(result);
        expect(result.error.message).toContain('listingId');
      }
      expect(source.getListingDetails).not.toHaveBeenCalled();
    });
  });

  describe('Integration scenarios', () => {
    it('should handle concurrent detail requests', async () => {
      const mockListing = createMockListing();
      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(mockListing));

      const requests = Array.from({ length: 5 }, (_, i) =>
        detailsTool.execute({ listingId: `200${i}` })
      );

      const results = await Promise.all(requests);

      results.forEach((result, _i) => {
        assertIsSuccess(result);
        expect(result.data.id).toBe(mockListing.id);
      });

      expect(source.getListingDetails).toHaveBeenCalledTimes(5);
    });

    it('should handle mixed success and error responses', async () => {
      const mockListing = createMockListing();
      let callCount = 0;

      (source.getListingDetails as any).mockImplementation(() => {
        callCount++;
        if (callCount % 2 === 0) {
          return Promise.resolve(createErrorResult('Not found'));
        }
        return Promise.resolve(createSuccessResult(mockListing));
      });

      const requests = Array.from({ length: 4 }, (_, i) =>
        detailsTool.execute({ listingId: `300${i}` })
      );

      const results = await Promise.all(requests);

      expect(results[0]!.success).toBe(true); // 1st call succeeds
      expect(results[1]!.success).toBe(false); // 2nd call fails
      expect(results[2]!.success).toBe(true); // 3rd call succeeds
      expect(results[3]!.success).toBe(false); // 4th call fails
    });

    it('should handle listings with minimal data', async () => {
      const minimalListing = createMockListing({
        id: '1014' as ListingId,
        title: 'Basic Title',
        url: 'https://www.olx.com.br/vi/1014',
        // All other fields undefined/optional
        price: undefined,
        description: undefined,
        location: undefined,
        seller: undefined,
      });

      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(minimalListing));

      const result = await detailsTool.execute({
        listingId: '1014',
      });

      assertIsSuccess(result);
      expect(result.data.id).toBe('1014');
      expect(result.data.title).toBe('Basic Title');
      expect(result.data.url).toBe('https://www.olx.com.br/vi/1014');
      expect(result.data.price).toBeUndefined();
      expect(result.data.description).toBeUndefined();
      expect(result.data.seller).toBeUndefined();
    });

    it('should handle large listing descriptions', async () => {
      const largeListing = createMockListing({
        description: 'A'.repeat(10000), // Very long description
        title: 'Listing with large description',
      });

      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(largeListing));

      const result = await detailsTool.execute({
        listingId: '1015',
      });

      assertIsSuccess(result);
      expect(result.data.description).toHaveLength(largeListing.description!.length);
    });
  });

  describe('Performance considerations', () => {
    it('should handle rapid successive requests', async () => {
      const mockListing = createMockListing();
      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(mockListing));

      const requests = Array.from({ length: 10 }, (_, i) =>
        detailsTool.execute({ listingId: `400${i}` })
      );

      const results = await Promise.all(requests);

      results.forEach(result => {
        assertIsSuccess(result);
      });

      expect(source.getListingDetails).toHaveBeenCalledTimes(10);
    });

    it('should not interfere with other tool instances', async () => {
      // Create another instance of the tool
      const anotherTool = new GetListingDetailsTool(source);

      const mockListing = createMockListing();
      (source.getListingDetails as any).mockResolvedValue(createSuccessResult(mockListing));

      // Execute from both instances
      const result1 = await detailsTool.execute({ listingId: '1012' });
      const result2 = await anotherTool.execute({ listingId: '1013' });

      assertIsSuccess(result1);
      assertIsSuccess(result2);

      expect(source.getListingDetails).toHaveBeenCalledTimes(2);
      expect(source.getListingDetails).toHaveBeenNthCalledWith(1, '1012', undefined, {
        includeImages: true,
        includeSellerInfo: true,
      });
      expect(source.getListingDetails).toHaveBeenNthCalledWith(2, '1013', undefined, {
        includeImages: true,
        includeSellerInfo: true,
      });
    });
  });
});
