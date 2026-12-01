import type { Response } from 'express';

/**
 * One response envelope for the whole API:
 *   success → { success: true, data, meta? }
 *   error   → { success: false, error: { code, message, details?, requestId } }  (see errorHandler)
 */
export function sendSuccess<T>(res: Response, data: T, statusCode = 200, meta?: Record<string, unknown>) {
  return res.status(statusCode).json({ success: true, data, ...(meta ? { meta } : {}) });
}
