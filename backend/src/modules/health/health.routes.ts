import { Router } from 'express';
import { isDatabaseReady, pingDatabase } from '../../lib/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/response.js';
import './health.schema.js'; // registers OpenAPI docs

export const healthRouter = Router();

healthRouter.get('/', (req, res) => {
  sendSuccess(res, {
    status: 'ok' as const,
    // The caller's own IP as the API resolved it. If this shows a proxy's IP, TRUST_PROXY is wrong
    // and rate limits would be shared by everyone.
    clientIp: req.ip,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version ?? '0.1.0',
  });
});

healthRouter.get('/ready', async (req, res) => {
  let database: { status: 'up' | 'down'; latencyMs?: number } = { status: 'down' };
  if (isDatabaseReady()) {
    try {
      database = { status: 'up', latencyMs: await pingDatabase() };
    } catch (err) {
      req.log.warn({ err }, 'Readiness: database ping failed');
    }
  }

  if (database.status !== 'up') {
    throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Service not ready', [
      { path: 'checks.database', message: 'MongoDB is unreachable' },
    ]);
  }
  sendSuccess(res, { status: 'ready' as const, checks: { database } });
});
