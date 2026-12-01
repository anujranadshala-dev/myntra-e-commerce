import 'express';
import type { Role } from '../modules/users/user.model.js';

declare global {
  namespace Express {
    interface Request {
      /** Query parsed by the `validate` middleware (Express 5's `req.query` is read-only). */
      validatedQuery?: unknown;
      /** Set by `requireAuth`. */
      auth?: { userId: string; role: Role };
    }
  }
}

export {};
