import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { isProduction } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { zodIssuesToDetails } from './validate.js';

/** Catches requests that matched no route. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

interface HttpParserError extends Error {
  type?: string;
  status?: number;
}

/** Maps known error types (ours, Zod, Mongoose, MongoDB, body-parser) to an ApiError. */
function normalizeError(err: unknown): ApiError | null {
  if (err instanceof ApiError) return err;

  if (err instanceof z.ZodError) return ApiError.validation(zodIssuesToDetails(err));

  if (err instanceof mongoose.Error.ValidationError) {
    return ApiError.validation(Object.values(err.errors).map(e => ({ path: e.path, message: e.message })));
  }

  // optimisticConcurrency: the document changed between read and save.
  if (err instanceof mongoose.Error.VersionError) {
    return ApiError.conflict('This resource was modified concurrently. Please retry.');
  }

  if (err instanceof mongoose.Error.CastError) {
    return ApiError.badRequest(`Invalid value for "${err.path}"`);
  }

  // Unique-index violation, e.g. registering an email that already exists.
  if (err instanceof mongoose.mongo.MongoServerError && err.code === 11000) {
    const fields = Object.keys(err.keyValue ?? {});
    return ApiError.conflict(
      fields.length ? `${fields.join(', ')} already exists` : 'Duplicate value',
      fields.map(path => ({ path, message: 'must be unique' })),
    );
  }

  const parserError = err as HttpParserError;
  if (parserError?.type === 'entity.parse.failed')
    return ApiError.badRequest('Malformed JSON in request body');
  if (parserError?.type === 'entity.too.large') {
    return new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }

  return null;
}

/**
 * The single place where errors become HTTP responses.
 * Express 5 sends rejected promises from async handlers here automatically, so there's no asyncHandler wrapper.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  const apiError = normalizeError(err);
  const requestId = String(req.id ?? '');

  if (!apiError) {
    // Unexpected: log the full error with the request context, but never leak internals to the client.
    req.log?.error({ err }, 'Unhandled error');
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: isProduction
          ? 'Something went wrong. Please try again later.'
          : String((err as Error)?.message ?? err),
        requestId,
        ...(isProduction ? {} : { stack: (err as Error)?.stack }),
      },
    });
    return;
  }

  if (apiError.statusCode >= 500) req.log?.error({ err }, apiError.message);

  res.status(apiError.statusCode).json({
    success: false,
    error: {
      code: apiError.code,
      message: apiError.message,
      ...(apiError.details?.length ? { details: apiError.details } : {}),
      requestId,
    },
  });
};
