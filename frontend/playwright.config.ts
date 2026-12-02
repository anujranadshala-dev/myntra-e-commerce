import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against a fully isolated stack (its own DB, API and web server on separate ports),
 * so they never touch your dev data. The API runs with no Gemini/Razorpay keys: the mock payment gateway
 * and a disabled assistant make the runs deterministic.
 *
 *   npm run e2e            # headless
 *   npm run e2e -- --ui    # Playwright UI mode
 */
const DB_PORT = 27555;
const API_PORT = 5055;
const WEB_PORT = 3055;
const isCI = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // flows share one seeded database
  workers: 1,
  retries: isCI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } },
      testIgnore: /mobile.spec.ts/,
    },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: [
    {
      // In-memory-binary MongoDB replica set (transactions) on its own port.
      command: 'npm run db:dev',
      cwd: '../backend',
      env: { DEV_DB_PORT: String(DB_PORT) },
      port: DB_PORT,
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      // Fresh deterministic data every run, then the API. Explicit env wins over backend/.env.
      command: 'npx tsx scripts/seed.ts && npx tsx src/server.ts',
      cwd: '../backend',
      env: {
        NODE_ENV: 'test', // also disables rate limiting for the many logins
        LOG_LEVEL: 'warn',
        PORT: String(API_PORT),
        MONGODB_URI: `mongodb://127.0.0.1:${DB_PORT}/myntra_e2e?replicaSet=rs0`,
        JWT_ACCESS_SECRET: 'e2e-secret-that-is-definitely-longer-than-32-characters',
        BCRYPT_ROUNDS: '4',
        CORS_ORIGINS: `http://localhost:${WEB_PORT}`,
        SEED_PRODUCTS: '400',
        SEED_ORDERS: '150',
        GEMINI_API_KEY: '',
        RAZORPAY_KEY_ID: '',
        RAZORPAY_KEY_SECRET: '',
        SEARCH_ENGINE: 'native',
      },
      url: `http://localhost:${API_PORT}/api/v1/health/ready`,
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      env: { VITE_API_PROXY_TARGET: `http://localhost:${API_PORT}` },
      url: `http://localhost:${WEB_PORT}`,
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
