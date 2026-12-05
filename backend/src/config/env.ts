import { z } from 'zod';

/**
 * All configuration comes from environment variables and is validated once at startup.
 * The app fails fast with a readable message instead of crashing later with `undefined`.
 */
const fields = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'must be a mongodb:// or mongodb+srv:// connection string'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform(value =>
      value
        .split(',')
        .map(origin => origin.trim())
        .filter(Boolean),
    ),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),

  // --- Auth ---
  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters (use: openssl rand -base64 48)'),
  /** Access-token lifetime in seconds. Short, because access tokens can't be revoked. */
  ACCESS_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  /** 'lax' when the web app and API share a site (proxy/rewrite); 'none' for cross-site (requires HTTPS). */
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  /**
   * OAuth client ID for "Continue with Google" (Google Cloud → APIs & Services → Credentials → Web client).
   * Not a secret: it ships to the browser. Leave empty to hide the Google button.
   */
  GOOGLE_CLIENT_ID: z
    .string()
    .optional()
    .transform(v => v || undefined)
    // Fail at startup, not at the user's first click: a typo (e.g. "false") reaches Google as a client ID
    // and every sign-in ends in "OAuth client was not found".
    .refine(v => v === undefined || /^[\w-]+\.apps\.googleusercontent\.com$/.test(v), {
      message: 'must be a Web client ID ending in .apps.googleusercontent.com (or empty to disable)',
    }),

  // --- Payments ---
  // Leave the Razorpay keys empty to use the built-in mock gateway (dev/test). Use rzp_test_* keys for Razorpay test mode.
  RAZORPAY_KEY_ID: z
    .string()
    .optional()
    .transform(v => v || undefined),
  RAZORPAY_KEY_SECRET: z
    .string()
    .optional()
    .transform(v => v || undefined),
  RAZORPAY_WEBHOOK_SECRET: z
    .string()
    .optional()
    .transform(v => v || undefined),
  /** Unpaid online orders release their reserved stock after this long. */
  PENDING_ORDER_TTL_MINUTES: z.coerce.number().int().min(1).default(15),
  /**
   * Production safety switch. Without Razorpay keys the mock gateway is used. In production that's only
   * allowed when explicitly enabled (demo deployments). Otherwise online payment is refused, not faked.
   */
  ALLOW_MOCK_PAYMENTS: z
    .enum(['true', 'false'])
    .default('false')
    .transform(v => v === 'true'),

  // --- Search ---
  /** auto: use Atlas Search if the products_search index exists, otherwise the native text index. */
  SEARCH_ENGINE: z.enum(['auto', 'atlas', 'native']).default('auto'),

  // --- AI assistant (Gemini) ---
  // Without a key the assistant endpoint answers 503 and the rest of the app works normally.
  GEMINI_API_KEY: z
    .string()
    .optional()
    .transform(v => v || undefined),
  /** Model IDs change often, so they are configured here rather than hard-coded. */
  /** Comma-separated fallback chain. Free-tier quotas are per model, so each extra model adds capacity. */
  GEMINI_CHAT_MODEL: z.string().default('gemini-3.8-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite'),
  GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-2'),
  /**
   * Optional relay for Gemini calls (frontend/api/gemini-relay.ts on Vercel, US region). Google rejects
   * requests from some hosting regions ("User location is not supported"). Leave empty to call Google directly.
   * Example: https://<your-vercel-domain>/api/gemini-relay
   */
  GEMINI_BASE_URL: z
    .string()
    .optional()
    .transform(v => v?.replace(/\/+$/, '') || undefined)
    .refine(v => v === undefined || /^https?:\/\/\S+$/.test(v), { message: 'must be an http(s) URL' }),
  /** Shared secret the relay requires (same value on Vercel). Required when GEMINI_BASE_URL is set. */
  GEMINI_RELAY_SECRET: z
    .string()
    .optional()
    .transform(v => v || undefined)
    .refine(v => v === undefined || v.length >= 32, { message: 'must be at least 32 characters' }),
  EMBEDDING_DIMENSIONS: z.coerce
    .number()
    .int()
    .refine(v => [768, 1536, 3072].includes(v), 'use 768, 1536 or 3072')
    .default(768),
  ASSISTANT_MAX_TOOL_ROUNDS: z.coerce.number().int().min(1).max(8).default(4),
});

// Rules that involve more than one variable.
const envSchema = fields.refine(e => !e.GEMINI_BASE_URL || e.GEMINI_RELAY_SECRET, {
  path: ['GEMINI_RELAY_SECRET'],
  message: 'is required when GEMINI_BASE_URL is set (the relay rejects calls without it)',
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(i => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    // The logger depends on env, so use console here.
    console.error(`Invalid environment configuration:\n${issues}\n\nSee backend/.env.example`);
    process.exit(1);
  }
  return Object.freeze(parsed.data);
}

export const env = loadEnv();
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
