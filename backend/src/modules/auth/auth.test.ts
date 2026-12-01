import { describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../app.js';
import { RefreshToken } from './refreshToken.model.js';
import { User } from '../users/user.model.js';
import { getRefreshCookie } from '../../test/helpers.js';

const app = createApp();
let n = 0;
const uniqueEmail = () => `shopper${++n}-${Date.now()}@test.dev`;

async function register(overrides: Record<string, unknown> = {}) {
  const body = { name: 'Asha Shopper', email: uniqueEmail(), password: 'password123', ...overrides };
  const res = await request(app).post('/api/v1/auth/register').send(body);
  return { res, body, cookie: getRefreshCookie(res.headers['set-cookie']) };
}

describe('POST /auth/register', () => {
  it('creates a user, returns an access token and sets a hardened refresh cookie', async () => {
    const { res } = await register();
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ name: 'Asha Shopper', role: 'user' });
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user._id).toBeUndefined();
    expect(typeof res.body.data.accessToken).toBe('string');

    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toMatch(/refresh_token=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(setCookie).toMatch(/SameSite=Lax/i);
  });

  it('stores a bcrypt hash, never the password', async () => {
    const { body } = await register();
    const user = await User.findOne({ email: body.email }).select('+passwordHash');
    expect(user?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(user?.passwordHash).not.toContain('password123');
  });

  it('rejects a duplicate email (case-insensitive) with 409', async () => {
    const { body } = await register();
    const { res } = await register({ email: body.email.toUpperCase() });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('can register a seller but never self-assign admin', async () => {
    expect((await register({ role: 'seller' })).res.body.data.user.role).toBe('seller');
    const { res } = await register({ role: 'admin' });
    expect(res.status).toBe(422);
  });

  it('validates input', async () => {
    const { res } = await register({ email: 'not-an-email', password: 'short' });
    expect(res.status).toBe(422);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['body.email', 'body.password']));
  });
});

describe('POST /auth/login', () => {
  it('logs in with valid credentials', async () => {
    const { body } = await register();
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: body.email, password: body.password });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(body.email);
    expect(getRefreshCookie(res.headers['set-cookie'])).toBeDefined();
  });

  it('returns the same 401 for a wrong password and an unknown email (no account enumeration)', async () => {
    const { body } = await register();
    const wrongPw = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: body.email, password: 'nope-nope' });
    const unknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: uniqueEmail(), password: 'nope-nope' });
    expect(wrongPw.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrongPw.body.error.message).toBe(unknown.body.error.message);
  });
});

describe('GET /auth/me (access token)', () => {
  it('returns the current user with a valid token', async () => {
    const { res } = await register();
    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${res.body.data.accessToken}`)
      .expect(200);
    expect(me.body.data.email).toBe(res.body.data.user.email);
  });

  it('rejects missing, tampered, expired and alg=none tokens', async () => {
    const { res } = await register();
    const token: string = res.body.data.accessToken;
    const userId = res.body.data.user.id;

    await request(app).get('/api/v1/auth/me').expect(401);
    await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token.slice(0, -2)}xx`)
      .expect(401);

    const expired = jwt.sign({ role: 'user' }, process.env.JWT_ACCESS_SECRET!, {
      subject: userId,
      issuer: 'myntra-api',
      audience: 'myntra-web',
      expiresIn: -10,
    });
    const expiredRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expired}`)
      .expect(401);
    expect(expiredRes.body.error.message).toMatch(/expired/i);

    const none = jwt.sign({ role: 'admin', sub: userId, iss: 'myntra-api', aud: 'myntra-web' }, '', {
      algorithm: 'none',
    });
    await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${none}`).expect(401);
  });
});

describe('POST /auth/refresh (rotation + reuse detection)', () => {
  it('rotates: returns a new access token and a NEW refresh cookie', async () => {
    const { cookie } = await register();
    const res = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie!).expect(200);
    const rotated = getRefreshCookie(res.headers['set-cookie']);
    expect(rotated).toBeDefined();
    expect(rotated).not.toBe(cookie);
    expect(typeof res.body.data.accessToken).toBe('string');
    expect(res.body.data.user).toBeDefined();
  });

  it('401 without a cookie', async () => {
    await request(app).post('/api/v1/auth/refresh').expect(401);
  });

  it('a concurrent reuse within the grace window fails but does NOT kill the session', async () => {
    const { cookie } = await register();
    const first = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie!).expect(200);
    await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie!).expect(401);
    const latest = getRefreshCookie(first.headers['set-cookie'])!;
    await request(app).post('/api/v1/auth/refresh').set('Cookie', latest).expect(200);
  });

  it('reusing an old token later is treated as theft: the whole token family is revoked', async () => {
    const { res: reg, cookie: original } = await register();
    const first = await request(app).post('/api/v1/auth/refresh').set('Cookie', original!).expect(200);
    const latest = getRefreshCookie(first.headers['set-cookie'])!;

    // Simulate time passing beyond the grace window.
    await RefreshToken.updateMany(
      { userId: reg.body.data.user.id, revokedAt: { $ne: null } },
      { $set: { revokedAt: new Date(Date.now() - 60_000) } },
    );

    // Attacker replays the stolen original token...
    await request(app).post('/api/v1/auth/refresh').set('Cookie', original!).expect(401);
    // ...so the legitimate user's latest token is now revoked as well.
    await request(app).post('/api/v1/auth/refresh').set('Cookie', latest).expect(401);
  });
});

describe('POST /auth/logout', () => {
  it('revokes the session and clears the cookie', async () => {
    const { cookie } = await register();
    const res = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie!).expect(204);
    expect(String(res.headers['set-cookie'])).toMatch(/refresh_token=;/);
    await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie!).expect(401);
  });
});
