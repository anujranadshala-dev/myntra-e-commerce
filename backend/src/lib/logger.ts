import { pino } from 'pino';
import { env, isProduction, isTest } from '../config/env.js';

/**
 * Structured JSON logs in production (ready for Datadog, Loki, CloudWatch, etc.),
 * pretty-printed logs in development. Secrets are redacted by path.
 */
export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.refreshToken',
    ],
    censor: '[REDACTED]',
  },
  ...(isProduction || isTest
    ? {}
    : {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
        },
      }),
});
