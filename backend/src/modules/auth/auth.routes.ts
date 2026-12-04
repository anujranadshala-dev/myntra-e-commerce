import { Router, type CookieOptions, type Request, type Response } from 'express';
import { env, isProduction } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/response.js';
import {
  ChangePasswordBody,
  DeleteAccountBody,
  GoogleLoginBody,
  LoginBody,
  RegisterBody,
  type ChangePasswordInput,
  type DeleteAccountInput,
  type GoogleLoginInput,
  type LoginInput,
  type RegisterInput,
} from './auth.schema.js';
import * as authService from './auth.service.js';
import { revokeRefreshToken } from './token.service.js';

export const REFRESH_COOKIE = 'refresh_token';

/**
 * httpOnly: JavaScript (and so XSS) can't read it. path: only sent to /auth endpoints, never to the rest of the API.
 * secure: HTTPS only in production. sameSite: blocks most cross-site request forgery on refresh/logout.
 */
const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: isProduction || env.COOKIE_SAMESITE === 'none',
  sameSite: env.COOKIE_SAMESITE,
  path: '/api/v1/auth',
});

const clientInfo = (req: Request) => ({ ip: req.ip, userAgent: req.get('user-agent') });

type Session = Awaited<ReturnType<typeof authService.login>>;

function sendSession(res: Response, session: Session, status = 200) {
  res.cookie(REFRESH_COOKIE, session.refresh.token, {
    ...cookieOptions(),
    expires: session.refresh.expiresAt,
  });
  const { refresh: _omit, ...body } = session;
  sendSuccess(res, body, status);
}

// Brute-force protection: 10 attempts per 15 minutes per IP on credential endpoints.
const credentialsLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, limit: 10 });

export const authRouter = Router();

authRouter.post('/register', credentialsLimiter, validate({ body: RegisterBody }), async (req, res) => {
  const session = await authService.register(req.body as RegisterInput, clientInfo(req));
  sendSession(res, session, 201);
});

authRouter.post('/login', credentialsLimiter, validate({ body: LoginBody }), async (req, res) => {
  const session = await authService.login(req.body as LoginInput, clientInfo(req));
  sendSession(res, session);
});

/** "Continue with Google": verifies Google's ID token, then starts a normal session (same cookie + JWT). */
authRouter.post('/google', credentialsLimiter, validate({ body: GoogleLoginBody }), async (req, res) => {
  const { credential } = req.body as GoogleLoginInput;
  sendSession(res, await authService.loginWithGoogle(credential, clientInfo(req)));
});

/** Public config for the login screen, so the Google client ID lives in ONE place (the API's env). */
authRouter.get('/config', (_req, res) => {
  sendSuccess(res, { googleClientId: env.GOOGLE_CLIENT_ID ?? null });
});

authRouter.post('/refresh', async (req, res) => {
  const token: unknown = req.cookies?.[REFRESH_COOKIE];
  if (typeof token !== 'string' || !token) throw ApiError.unauthorized('No session');
  try {
    sendSession(res, await authService.refresh(token, clientInfo(req)));
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, cookieOptions());
    throw err;
  }
});

authRouter.post('/logout', async (req, res) => {
  const token: unknown = req.cookies?.[REFRESH_COOKIE];
  if (typeof token === 'string' && token) await revokeRefreshToken(token);
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  sendSuccess(res, await authService.getUserById(req.auth!.userId));
});

/**
 * Change password: requires the current one, revokes every session (other devices are signed out),
 * then starts a fresh session for this device.
 */
authRouter.post(
  '/change-password',
  requireAuth,
  credentialsLimiter,
  validate({ body: ChangePasswordBody }),
  async (req, res) => {
    const { currentPassword, newPassword } = req.body as ChangePasswordInput;
    sendSession(
      res,
      await authService.changePassword(req.auth!.userId, currentPassword, newPassword, clientInfo(req)),
    );
  },
);

/** Permanently delete the account (password + typed confirmation). Clears the session cookie. */
authRouter.delete(
  '/account',
  requireAuth,
  credentialsLimiter,
  validate({ body: DeleteAccountBody }),
  async (req, res) => {
    await authService.deleteAccount(req.auth!.userId, (req.body as DeleteAccountInput).password);
    res.clearCookie(REFRESH_COOKIE, cookieOptions());
    res.status(204).end();
  },
);
