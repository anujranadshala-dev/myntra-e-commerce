import { logger } from '../../lib/logger.js';
import { expirePendingOrders } from './order.service.js';

const INTERVAL_MS = 60_000;

/**
 * In-process sweeper that releases stock held by unpaid online orders.
 *
 * Safe with several API instances: each cancellation is a guarded transaction (status: PENDING_PAYMENT),
 * so two instances can't cancel the same order or release its stock twice. At larger scale this moves
 * to a dedicated worker or queue (BullMQ, Agenda) or a scheduled job.
 */
export function startOrderExpiryJob() {
  const timer = setInterval(() => {
    expirePendingOrders().catch(err => logger.error({ err }, 'Order expiry job failed'));
  }, INTERVAL_MS);
  timer.unref(); // never keeps the process alive during shutdown
  return () => clearInterval(timer);
}
