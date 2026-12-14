import type { Browser, Page, ElementHandle } from 'playwright';
import { vi, type MockedFunction } from 'vitest';

import type { Result } from '../../src/core/types.js';
import type { Listing, ListingId, SearchResult } from '../../src/scrapers/olx-br/types.js';

/**
 * Test utilities for creating mock data and assertions
 */

// Mock data factories
export const createMockListing = (overrides: Partial<Listing> = {}): Listing => ({
  id: 'listing-123' as ListingId,
  title: 'Test Listing',
  price: 'R$ 100',
  location: 'Centro, Campinas - SP',
  category: 'Electronics',
  imageUrl: 'https://example.com/image.jpg',
  url: 'https://sp.olx.com.br/regiao-de-campinas/item-123',
  publishedAt: new Date('2023-01-01'),
  description: 'Test description',
  seller: { name: 'Test Seller', professional: false },
  ...overrides,
});

export const createMockSearchResult = (overrides: Partial<SearchResult> = {}): SearchResult => ({
  listings: [createMockListing(), createMockListing({ id: 'listing-456' as ListingId })],
  totalCount: 2,
  currentPage: 1,
  totalPages: 1,
  hasNextPage: false,
  ...overrides,
});

// Result helpers
export const createSuccessResult = <T>(data: T): Result<T> => ({
  success: true,
  data,
});

export const createErrorResult = <T>(error: string | Error): Result<T> => ({
  success: false,
  error: error instanceof Error ? error : new Error(error),
});

// Assertion helpers
export const assertIsSuccess = <T>(
  result: Result<T>
): asserts result is { success: true; data: T } => {
  if (!result.success) {
    throw new Error(`Expected success result, got error: ${result.error.message}`);
  }
};

export const assertIsError = <T>(
  result: Result<T>
): asserts result is { success: false; error: Error } => {
  if (result.success) {
    throw new Error('Expected error result, got success');
  }
};

// Time helpers
export const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

export const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`Timeout after ${ms}ms`)), ms)
    ),
  ]);

// Mock browser utilities
export interface MockPage {
  goto: MockedFunction<Page['goto']>;
  $: MockedFunction<Page['$']>;
  $$: MockedFunction<Page['$$']>;
  $eval: MockedFunction<Page['$eval']>;
  $$eval: MockedFunction<Page['$$eval']>;
  waitForSelector: MockedFunction<Page['waitForSelector']>;
  close: MockedFunction<Page['close']>;
  url: MockedFunction<() => string>;
  setDefaultTimeout: MockedFunction<Page['setDefaultTimeout']>;
}

export interface MockBrowser {
  newPage: MockedFunction<Browser['newPage']>;
  close: MockedFunction<Browser['close']>;
  pages: MockedFunction<Browser['pages']>;
}

export interface MockElementHandle {
  $eval: MockedFunction<ElementHandle['$eval']>;
  getAttribute: MockedFunction<ElementHandle['getAttribute']>;
  textContent: MockedFunction<ElementHandle['textContent']>;
  innerHTML: MockedFunction<ElementHandle['innerHTML']>;
}

export const createMockElementHandle = (
  overrides: Partial<MockElementHandle> = {}
): MockElementHandle => ({
  $eval: vi.fn(),
  getAttribute: vi.fn(),
  textContent: vi.fn(),
  innerHTML: vi.fn(),
  ...overrides,
});

export const createMockPage = (overrides: Partial<MockPage> = {}): MockPage =>
  ({
    goto: vi.fn().mockResolvedValue(undefined),
    // Defaults mirror a page where nothing matches, so callers always get a
    // promise back rather than undefined.
    $: vi.fn().mockResolvedValue(null),
    $$: vi.fn().mockResolvedValue([]),
    $eval: vi.fn().mockRejectedValue(new Error('No element matches selector')),
    $$eval: vi.fn().mockResolvedValue([]),
    waitForSelector: vi.fn().mockResolvedValue(createMockElementHandle()),
    close: vi.fn().mockResolvedValue(undefined),
    url: vi.fn().mockReturnValue('https://www.olx.com.br'),
    setDefaultTimeout: vi.fn(),
    ...overrides,
  }) as MockPage;

export const createMockBrowser = (overrides: Partial<MockBrowser> = {}): MockBrowser => ({
  newPage: vi.fn().mockResolvedValue(createMockPage()),
  close: vi.fn().mockResolvedValue(undefined),
  pages: vi.fn().mockReturnValue([]),
  ...overrides,
});

// Test environment helpers
export const setupTestEnvironment = () => {
  // Suppress console output during tests unless explicitly needed
  const originalConsole = global.console;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  return {
    enableConsole: () => {
      global.console = originalConsole;
    },
    disableConsole: () => {
      global.console = {
        ...console,
        log: vi.fn(),
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };
    },
  };
};
