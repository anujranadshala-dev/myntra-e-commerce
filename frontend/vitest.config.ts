import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'node',
      include: ['src/**/*.test.{ts,tsx}'],
      // fetch in Node needs an absolute URL.
      env: { VITE_API_BASE_URL: 'http://api.test/api/v1' },
    },
  }),
);
