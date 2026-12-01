import type { RequestHandler } from 'express';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../modules/auth/token.service.js';
import type { Role } from '../modules/users/user.model.js';

/**
 * Verifies `Authorization: Bearer <jwt>` and sets `req.auth`.
 * Stateless: no DB lookup per request. That's the point of short-lived access tokens.
 */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(ApiError.unauthorized());
  const payload = verifyAccessToken(header.slice('Bearer '.length).trim());
  req.auth = { userId: payload.sub, role: payload.role };
  next();
};

/** Role-based access control. Use after requireAuth: `router.post('/', requireAuth, requireRole('seller', 'admin'), ...)` */
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth) return next(ApiError.unauthorized());
    if (!roles.includes(req.auth.role)) return next(ApiError.forbidden());
    next();
  };
