import type { HttpOptions } from '@google/genai';
import { env } from '../../config/env.js';

/**
 * Where Gemini requests go. Normally straight to Google. With GEMINI_BASE_URL set, they go through the
 * US relay (frontend/api/gemini-relay.ts), because Google rejects calls from some hosting regions.
 * Used by both the chat model and the embeddings client, so search and chat take the same route.
 */
export function geminiHttpOptions(): HttpOptions {
  if (!env.GEMINI_BASE_URL) return {};
  return {
    baseUrl: env.GEMINI_BASE_URL,
    headers: { 'x-relay-secret': env.GEMINI_RELAY_SECRET! },
  };
}
