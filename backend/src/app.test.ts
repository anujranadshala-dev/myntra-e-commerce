import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { Router } from 'express';
import { createApp } from './app.js';
import { apiRouter } from './routes.js';
import { validate } from './middleware/validate.js';
import { z } from './docs/openapi.js';

// Test-only routes for exercising the cross-cutting middleware.
const testRouter = Router();
testRouter.post(
  '/echo',
  validate({
    body: z.object({ email: z.email(), qty: z.coerce.number().int().min(1) }),
    query: z.object({ page: z.coerce.number().int().min(1).default(1) }),
  }),
  (req, res) => {
    res.json({ success: true, data: { body: req.body, query: req.validatedQuery } });
  },
);
testRouter.get('/boom', async () => {
  throw new Error('secret internal detail');
});
apiRouter.use('/__test', testRouter);

const app = createApp();

describe('health', () => {
  it('GET /api/v1/health → 200 liveness', async () => {
    const res = await request(app).get('/api/v1/health').expect(200);
    expect(res.body).toMatchObject({ success: true, data: { status: 'ok' } });
  });

  it('resolves the real client IP behind two proxies (Vercel edge + Render LB) with TRUST_PROXY=2', async () => {
    const proxied = createApp();
    proxied.set('trust proxy', 2);
    // Each proxy appends the address it received the request from: [client, vercel-edge], socket = render LB.
    const res = await request(proxied)
      .get('/api/v1/health')
      .set('X-Forwarded-For', '198.51.100.1, 203.0.113.7, 76.76.21.21')
      .expect(200);
    // The spoofed left-most entry is ignored: only the hops our own proxies added are trusted.
    expect(res.body.data.clientIp).toBe('203.0.113.7');
  });

  it('GET /api/v1/health/ready → 200 when MongoDB is up', async () => {
    const res = await request(app).get('/api/v1/health/ready').expect(200);
    expect(res.body.data.checks.database.status).toBe('up');
    expect(typeof res.body.data.checks.database.latencyMs).toBe('number');
  });
});

describe('cross-cutting behaviour', () => {
  it('unknown route → 404 with the error envelope and a request id', async () => {
    const res = await request(app).get('/api/v1/nope').expect(404);
    expect(res.body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('propagates a caller-supplied X-Request-Id, rejects unsafe ones', async () => {
    const ok = await request(app).get('/api/v1/health').set('X-Request-Id', 'trace-abc-123');
    expect(ok.headers['x-request-id']).toBe('trace-abc-123');
    const bad = await request(app).get('/api/v1/health').set('X-Request-Id', '<script>');
    expect(bad.headers['x-request-id']).not.toBe('<script>');
  });

  it('sets security headers and hides x-powered-by', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('CORS: allows the configured origin with credentials, not others', async () => {
    const allowed = await request(app).get('/api/v1/health').set('Origin', 'http://localhost:3000');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    const denied = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('malformed JSON → 400 BAD_REQUEST (not a 500)', async () => {
    const res = await request(app)
      .post('/api/v1/__test/echo')
      .set('Content-Type', 'application/json')
      .send('{"email": ')
      .expect(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('validation → 422 with every issue listed by path', async () => {
    const res = await request(app)
      .post('/api/v1/__test/echo?page=0')
      .send({ email: 'nope', qty: 0 })
      .expect(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = res.body.error.details.map((d: { path: string }) => d.path).sort();
    expect(paths).toEqual(['body.email', 'body.qty', 'query.page']);
  });

  it('validation coerces and applies defaults', async () => {
    const res = await request(app)
      .post('/api/v1/__test/echo')
      .send({ email: 'a@b.co', qty: '2' })
      .expect(200);
    expect(res.body.data).toEqual({ body: { email: 'a@b.co', qty: 2 }, query: { page: 1 } });
  });

  it('async errors reach the error handler (Express 5) → 500 envelope', async () => {
    const res = await request(app).get('/api/v1/__test/boom').expect(500);
    expect(res.body).toMatchObject({ success: false, error: { code: 'INTERNAL_ERROR' } });
  });

  it('body larger than 100kb → 413', async () => {
    const res = await request(app)
      .post('/api/v1/__test/echo')
      .send({ email: 'a@b.co', qty: 1, pad: 'x'.repeat(110_000) })
      .expect(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('docs', () => {
  it('serves a valid OpenAPI 3.1 document', async () => {
    const res = await request(app).get('/api/docs.json').expect(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(Object.keys(res.body.paths)).toEqual(expect.arrayContaining(['/health', '/health/ready']));
  });
});

describe('readiness when the database is down', () => {
  afterEach(async () => {
    await mongoose.connect(process.env.MONGODB_URI!);
  });

  it('GET /api/v1/health/ready → 503 SERVICE_UNAVAILABLE', async () => {
    await mongoose.disconnect();
    const res = await request(app).get('/api/v1/health/ready').expect(503);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });
});
