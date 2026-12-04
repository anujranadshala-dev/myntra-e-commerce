import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { User } from '../users/user.model.js';
import { getRefreshCookie } from '../../test/helpers.js';
import { setGoogleVerifierForTests, type GoogleIdentity } from './google.js';
import { ApiError } from '../../utils/ApiError.js';

const app = createApp();
let n = 0;

/**
 * Fake Google: the "ID token" is a key into this table. A token not in the table is rejected like a
 * forged one. The real verifier (signature, audience, expiry, email_verified) lives in google.ts.
 */
const identities = new Map<string, GoogleIdentity>();
function googleAccount(overrides: Partial<GoogleIdentity> = {}) {
  const id = ++n;
  const identity = {
    sub: `google-sub-${id}-${Date.now()}`,
    email: `gmail-user${id}-${Date.now()}@gmail.test`,
    name: 'Priya Google',
    ...overrides,
  };
  const token = `fake-google-id-token-${id}-${Date.now()}`;
  identities.set(token, identity);
  return { token, identity };
}

const google = (credential: string) => request(app).post('/api/v1/auth/google').send({ credential });

beforeEach(() => {
  setGoogleVerifierForTests(async token => {
    const identity = identities.get(token);
    if (!identity) throw ApiError.unauthorized('Google sign-in failed. Please try again.');
    return identity;
  });
});
afterEach(() => setGoogleVerifierForTests());

describe('POST /auth/google', () => {
  it('signs up a new shopper without a password and starts a normal session', async () => {
    const { token, identity } = googleAccount();
    const res = await google(token);

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({
      email: identity.email,
      name: 'Priya Google',
      role: 'user',
      hasPassword: false,
      googleLinked: true,
    });
    expect(res.body.data.user.googleId).toBeUndefined(); // Google's ID stays server-side
    expect(typeof res.body.data.accessToken).toBe('string');
    expect(getRefreshCookie(res.headers['set-cookie'])).toBeDefined();

    // No password exists, so password login fails with the usual generic message.
    const pw = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: identity.email, password: 'anything123' });
    expect(pw.status).toBe(401);
  });

  it('logs the same Google account into the same user next time (no duplicates)', async () => {
    const { token, identity } = googleAccount();
    const first = await google(token);
    const second = await google(token);
    expect(second.status).toBe(200);
    expect(second.body.data.user.id).toBe(first.body.data.user.id);
    expect(await User.countDocuments({ email: identity.email })).toBe(1);
  });

  it('links an existing password account, removes its password and ends its old sessions', async () => {
    const { token, identity } = googleAccount();
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Early Bird', email: identity.email, password: 'password123' });
    const oldCookie = getRefreshCookie(reg.headers['set-cookie'])!;

    const res = await google(token);
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({
      id: reg.body.data.user.id,
      hasPassword: false,
      googleLinked: true,
    });

    // Pre-account hijacking defence: whoever set that unverified password can't use it any more…
    const pw = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: identity.email, password: 'password123' });
    expect(pw.status).toBe(401);
    // …and any session they already had is revoked.
    const refresh = await request(app).post('/api/v1/auth/refresh').set('Cookie', oldCookie);
    expect(refresh.status).toBe(401);
  });

  it('refuses to take over an email linked to a different Google account', async () => {
    const original = googleAccount();
    await google(original.token);
    const other = googleAccount({ email: original.identity.email, sub: 'some-other-google-sub' });

    const res = await google(other.token);
    expect(res.status).toBe(409);
  });

  it('rejects a token Google did not sign', async () => {
    const res = await google('x'.repeat(40));
    expect(res.status).toBe(401);
  });

  it('validates the body', async () => {
    expect((await request(app).post('/api/v1/auth/google').send({})).status).toBe(422);
  });

  it('answers 503 when Google sign-in is not configured', async () => {
    setGoogleVerifierForTests(); // the real verifier; tests run without GOOGLE_CLIENT_ID
    const res = await google('x'.repeat(40));
    expect(res.status).toBe(503);
  });
});

describe('Google-only accounts: password and deletion', () => {
  async function googleUser() {
    const { token, identity } = googleAccount();
    const res = await google(token);
    return { identity, auth: `Bearer ${res.body.data.accessToken}` };
  }

  it('can set a first password without a current one, then log in with it', async () => {
    const { identity, auth } = await googleUser();
    const set = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', auth)
      .send({ newPassword: 'brand-new-pass' });
    expect(set.status).toBe(200);
    expect(set.body.data.user.hasPassword).toBe(true);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: identity.email, password: 'brand-new-pass' });
    expect(login.status).toBe(200);

    // Now that a password exists, changing it requires the current one again.
    const again = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${login.body.data.accessToken}`)
      .send({ newPassword: 'another-pass-1' });
    expect(again.status).toBe(422);
  });

  it('can delete the account with the typed confirmation only', async () => {
    const { identity, auth } = await googleUser();
    const res = await request(app)
      .delete('/api/v1/auth/account')
      .set('Authorization', auth)
      .send({ confirm: 'DELETE' });
    expect(res.status).toBe(204);
    expect(await User.exists({ email: identity.email })).toBeNull();
  });

  it('password accounts still need their password to delete', async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Pass Word', email: `pw-${Date.now()}@test.dev`, password: 'password123' });
    const res = await request(app)
      .delete('/api/v1/auth/account')
      .set('Authorization', `Bearer ${reg.body.data.accessToken}`)
      .send({ confirm: 'DELETE' });
    expect(res.status).toBe(422);
  });
});

describe('GET /auth/config', () => {
  it('reports Google sign-in as disabled when no client ID is set', async () => {
    const res = await request(app).get('/api/v1/auth/config');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ googleClientId: null });
  });
});
