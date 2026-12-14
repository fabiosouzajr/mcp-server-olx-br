import { defineConfig } from 'vitest/config';

// Opt-in checks against the real olx.com.br. No setupFiles: tests/setup.ts mocks Playwright.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/live/**/*.live.test.ts'],
    testTimeout: 120000,
  },
});
