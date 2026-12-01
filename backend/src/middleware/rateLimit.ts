import { rateLimit, type Options } from 'express-rate-limit';
import { isTest } from '../config/env.js';

const handler: Options['handler'] = (req, res, _next, options) => {
  res.status(options.statusCode).json({
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many requests, please slow down.',
      requestId: String(req.id ?? ''),
    },
  });
};

/**
 * Baseline limit for the whole API. Stricter, route-specific limiters (login, chatbot) are added in later phases.
 * In-memory store for now. Switch to a Redis store when running more than one instance.
 */
export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => isTest,
  handler,
});

export const createRateLimiter = (opts: { windowMs: number; limit: number }) =>
  rateLimit({ ...opts, standardHeaders: 'draft-8', legacyHeaders: false, handler, skip: () => isTest });
