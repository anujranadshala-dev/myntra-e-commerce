import type { RequestHandler } from 'express';
import { z, type ZodType } from 'zod';
import { ApiError, type ErrorDetail } from '../utils/ApiError.js';

interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export const zodIssuesToDetails = (error: z.ZodError, prefix?: string): ErrorDetail[] =>
  error.issues.map(issue => ({
    path: [prefix, ...issue.path.map(String)].filter(Boolean).join('.'),
    message: issue.message,
  }));

/**
 * Validates and *transforms* (coerces, trims, applies defaults) the request with Zod.
 * - `req.body` and `req.params` are replaced with the parsed values.
 * - The parsed query goes on `req.validatedQuery`, because `req.query` is a read-only getter in Express 5.
 * All issues from every part are reported together in one 422 response.
 */
export const validate =
  (schemas: Schemas): RequestHandler =>
  (req, _res, next) => {
    const details: ErrorDetail[] = [];

    const run = <T extends keyof Schemas>(part: T, input: unknown) => {
      const schema = schemas[part];
      if (!schema) return undefined;
      const result = schema.safeParse(input);
      if (!result.success) {
        details.push(...zodIssuesToDetails(result.error, part));
        return undefined;
      }
      return result.data;
    };

    const body = run('body', req.body ?? {});
    const query = run('query', req.query);
    const params = run('params', req.params);

    if (details.length > 0) return next(ApiError.validation(details));

    if (schemas.body) req.body = body;
    if (schemas.params) req.params = params as typeof req.params;
    if (schemas.query) req.validatedQuery = query;
    next();
  };
