import type { Server } from 'node:http';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { connectDatabase, disconnectDatabase } from './lib/db.js';
import { createApp } from './app.js';
import { startOrderExpiryJob } from './modules/orders/order.expiry.js';
import { detectSearchEngine } from './modules/search/searchEngine.js';
import { detectVectorBackend } from './modules/assistant/retrieval.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function bootstrap() {
  await connectDatabase(env.MONGODB_URI);
  await detectSearchEngine();
  await detectVectorBackend();

  const app = createApp();
  const stopExpiryJob = startOrderExpiryJob();
  const server: Server = app.listen(env.PORT, () => {
    logger.info(`API listening on http://localhost:${env.PORT} (docs: /api/docs) [${env.NODE_ENV}]`);
  });

  /**
   * Graceful shutdown: stop accepting connections, let in-flight requests finish,
   * then close the DB pool. Containers send SIGTERM before killing the process.
   */
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down gracefully');
    stopExpiryJob();

    const forceExit = setTimeout(() => {
      logger.error('Graceful shutdown timed out, forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExit.unref();

    server.close(async err => {
      if (err) logger.error({ err }, 'Error while closing HTTP server');
      await disconnectDatabase().catch(dbErr => logger.error({ err: dbErr }, 'Error while closing DB'));
      logger.info('Shutdown complete');
      process.exit(err ? 1 : 0);
    });
    server.closeIdleConnections();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

// Crash loudly on programming errors. The process manager (Docker/Render) restarts the process.
process.on('unhandledRejection', reason => {
  logger.fatal({ err: reason }, 'Unhandled promise rejection');
  process.exit(1);
});
process.on('uncaughtException', err => {
  logger.fatal({ err }, 'Uncaught exception');
  process.exit(1);
});

bootstrap().catch(err => {
  logger.fatal({ err }, 'Failed to start server');
  process.exit(1);
});
