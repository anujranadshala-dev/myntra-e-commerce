import { randomUUID } from 'node:crypto';
import express, { type Express } from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRouter } from './routes.js';
import { generateOpenApiDocument } from './docs/openapi.js';
import { razorpayWebhookHandler, webhookRawBody } from './modules/payments/payment.routes.js';

const REQUEST_ID_PATTERN = /^[\w-]{1,64}$/;

/**
 * Builds the Express app without starting a server or connecting to the database,
 * so tests can drive it in-process with supertest.
 */
export function createApp(): Express {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);

  // Request ID + structured request logging. An upstream X-Request-Id is reused so traces line up across services.
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      autoLogging: { ignore: req => req.url?.startsWith('/api/v1/health') ?? false },
    }),
  );

  // Security headers (CSP, HSTS, noSniff, frameguard, ...). Also removes X-Powered-By.
  app.use(helmet());

  // Only allow-listed browser origins. `credentials: true` lets the refresh-token cookie through (Phase 2).
  app.use(
    cors({
      origin: (origin, callback) => callback(null, !origin || env.CORS_ORIGINS.includes(origin)),
      credentials: true,
    }),
  );

  app.use(compression());
  // Webhook BEFORE express.json(): signature verification needs the exact raw bytes.
  app.post('/api/v1/payments/razorpay/webhook', webhookRawBody, razorpayWebhookHandler);
  // Small body limits reduce the attack surface. Image uploads go directly to Cloudinary, not through the API.
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());

  app.use('/api', apiRateLimiter);
  app.use('/api/v1', apiRouter);

  // API docs: interactive UI plus the raw spec (importable into Postman or used for client generation).
  const openApiDocument = generateOpenApiDocument();
  app.get('/api/docs.json', (_req, res) => {
    res.json(openApiDocument);
  });
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument, { customSiteTitle: 'Myntra Clone API' }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
