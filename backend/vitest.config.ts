import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    globalSetup: ['src/test/globalSetup.ts'],
    setupFiles: ['src/test/setup.ts'],
    // First run downloads the MongoDB binary.
    hookTimeout: 120_000,
    testTimeout: 15_000,
  },
});
