import express, { Router, type RequestHandler } from 'express';
import { env, isProduction } from '../../config/env.js';
import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';
import { logger } from '../../lib/logger.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/response.js';
import { Order } from '../orders/order.model.js';
import { markOrderPaid, markPaymentFailed } from '../orders/order.service.js';
import { mockProvider, paymentProvider } from './payment.provider.js';

const log = logger.child({ module: 'payments' });

interface RazorpayWebhookEvent {
  event: string;
  payload: {
    payment?: { entity: { id: string; order_id: string } };
    order?: { entity: { id: string } };
  };
}

/**
 * Gateway → server notification. It's the safety net when the customer closes the tab after paying,
 * before the browser could call verify-payment.
 *
 * Mounted with express.raw (see app.ts): the HMAC must be computed over the exact bytes received.
 * Re-serialised JSON would differ in whitespace and the signature would never match.
 */
export const razorpayWebhookHandler: RequestHandler = async (req, res) => {
  const signature = req.get('X-Razorpay-Signature');
  const raw = req.body as Buffer;
  if (!signature || !Buffer.isBuffer(raw) || !paymentProvider.verifyWebhookSignature(raw, signature)) {
    log.warn('Rejected webhook with invalid signature');
    throw ApiError.badRequest('Invalid signature');
  }

  const event = JSON.parse(raw.toString('utf8')) as RazorpayWebhookEvent;
  const payment = event.payload.payment?.entity;
  const providerOrderId = payment?.order_id ?? event.payload.order?.entity.id;
  log.info({ event: event.event, providerOrderId }, 'Webhook received');

  try {
    if ((event.event === 'payment.captured' || event.event === 'order.paid') && providerOrderId && payment) {
      await markOrderPaid(providerOrderId, payment.id);
    } else if (event.event === 'payment.failed' && providerOrderId) {
      await markPaymentFailed(providerOrderId);
    }
  } catch (err) {
    // Unknown order ids (e.g. events from another environment) are acknowledged, not retried forever.
    if (!(err instanceof ApiError && err.statusCode === 404)) throw err;
  }
  // Acknowledge quickly. The gateway retries on non-2xx.
  res.json({ received: true });
};

export const webhookRawBody = express.raw({ type: 'application/json', limit: '100kb' });

/** Dev/test only: plays the gateway's hosted checkout when no Razorpay keys are configured. */
export const mockGatewayRouter = Router();
const MockPayBody = z.object({
  providerOrderId: z.string().min(1),
  outcome: z.enum(['success', 'failure']).default('success'),
});

mockGatewayRouter.post('/pay', requireAuth, validate({ body: MockPayBody }), async (req, res) => {
  if (!mockProvider || (isProduction && !env.ALLOW_MOCK_PAYMENTS)) throw ApiError.notFound();
  const { providerOrderId, outcome } = req.body as z.infer<typeof MockPayBody>;
  const order = await Order.findOne({ 'payment.providerOrderId': providerOrderId, userId: req.auth!.userId });
  if (!order) throw ApiError.notFound('Order not found');
  if (outcome === 'failure') {
    await markPaymentFailed(providerOrderId);
    throw new ApiError(
      402 as number,
      'PAYMENT_VERIFICATION_FAILED',
      'Payment declined by the bank (simulated)',
    );
  }
  sendSuccess(res, mockProvider.simulatePayment(providerOrderId));
});

// ---------- OpenAPI ----------
registry.registerPath({
  method: 'post',
  path: '/payments/razorpay/webhook',
  tags: ['Payments'],
  summary: 'Razorpay webhook (payment.captured, order.paid, payment.failed)',
  description: 'Verified with HMAC-SHA256 of the raw body (`X-Razorpay-Signature`). Idempotent.',
  responses: { 200: { description: 'Acknowledged' }, 400: errorResponse('Invalid signature') },
});
registry.registerPath({
  method: 'post',
  path: '/payments/mock/pay',
  tags: ['Payments'],
  summary: '[dev only] Simulate the gateway checkout when no Razorpay keys are set',
  security: [{ bearerAuth: [] }],
  request: { body: { content: { 'application/json': { schema: MockPayBody } } } },
  responses: {
    200: {
      description: 'What the gateway would return to the browser',
      content: {
        'application/json': {
          schema: successEnvelope(
            z.object({
              razorpay_order_id: z.string(),
              razorpay_payment_id: z.string(),
              razorpay_signature: z.string(),
            }),
          ),
        },
      },
    },
    402: errorResponse('Simulated decline'),
  },
});
