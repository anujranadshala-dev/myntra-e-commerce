import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env, isProduction } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { ApiError } from '../../utils/ApiError.js';

/**
 * Payment gateway abstraction. Order code talks to this interface, never to Razorpay directly, so:
 *  - tests and local dev run against the mock (no account, no network)
 *  - swapping or adding a gateway (Stripe, PayU) doesn't touch order logic.
 */
export interface PaymentProvider {
  readonly name: 'razorpay' | 'mock';
  /** Public key the browser needs to open the checkout. */
  readonly keyId: string;
  createOrder(params: {
    amountPaise: number;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<{ providerOrderId: string }>;
  /** Checks the signature the gateway's checkout returns to the browser (HMAC of "order_id|payment_id"). */
  verifyPaymentSignature(params: { providerOrderId: string; paymentId: string; signature: string }): boolean;
  /** Checks the webhook signature (HMAC of the raw request body). */
  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean;
}

const hmacHex = (secret: string, data: string | Buffer) =>
  createHmac('sha256', secret).update(data).digest('hex');

/** Constant-time comparison: a plain `===` leaks, via timing, how many leading characters matched. */
export function safeEqualHex(expected: string, received: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(received, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------------------------
// Razorpay (https://razorpay.com/docs/payments/server-integration/nodejs/)
// ---------------------------------------------------------------------------------------------
class RazorpayProvider implements PaymentProvider {
  readonly name = 'razorpay' as const;
  constructor(
    readonly keyId: string,
    private readonly keySecret: string,
    private readonly webhookSecret?: string,
  ) {}

  async createOrder({
    amountPaise,
    receipt,
    notes,
  }: {
    amountPaise: number;
    receipt: string;
    notes?: Record<string, string>;
  }) {
    let res: Response;
    try {
      res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64')}`,
        },
        body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt, notes }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      logger.error({ err }, 'Razorpay order creation failed (network)');
      throw ApiError.serviceUnavailable('Payment gateway is unreachable. Please try again.');
    }
    if (!res.ok) {
      logger.error(
        { status: res.status, body: await res.text().catch(() => '') },
        'Razorpay order creation failed',
      );
      throw ApiError.serviceUnavailable('Payment gateway error. Please try again.');
    }
    const body = (await res.json()) as { id: string };
    return { providerOrderId: body.id };
  }

  verifyPaymentSignature({
    providerOrderId,
    paymentId,
    signature,
  }: {
    providerOrderId: string;
    paymentId: string;
    signature: string;
  }) {
    return safeEqualHex(hmacHex(this.keySecret, `${providerOrderId}|${paymentId}`), signature);
  }

  verifyWebhookSignature(rawBody: Buffer, signature: string) {
    if (!this.webhookSecret) return false;
    return safeEqualHex(hmacHex(this.webhookSecret, rawBody), signature);
  }
}

// ---------------------------------------------------------------------------------------------
// Mock gateway: same signature scheme as Razorpay, so verification code paths are exercised for real.
// ---------------------------------------------------------------------------------------------
export const MOCK_SECRET = 'mock-gateway-secret-not-for-production';

class MockProvider implements PaymentProvider {
  readonly name = 'mock' as const;
  readonly keyId = 'mock_key';

  async createOrder() {
    return { providerOrderId: `order_mock_${randomBytes(8).toString('hex')}` };
  }

  /** Plays the role of the gateway's checkout: produces what Razorpay would hand back to the browser. */
  simulatePayment(providerOrderId: string) {
    const paymentId = `pay_mock_${randomBytes(8).toString('hex')}`;
    return {
      razorpay_order_id: providerOrderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: hmacHex(MOCK_SECRET, `${providerOrderId}|${paymentId}`),
    };
  }

  verifyPaymentSignature({
    providerOrderId,
    paymentId,
    signature,
  }: {
    providerOrderId: string;
    paymentId: string;
    signature: string;
  }) {
    return safeEqualHex(hmacHex(MOCK_SECRET, `${providerOrderId}|${paymentId}`), signature);
  }

  verifyWebhookSignature(rawBody: Buffer, signature: string) {
    return safeEqualHex(hmacHex(MOCK_SECRET, rawBody), signature);
  }
}

function createProvider(): PaymentProvider {
  if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
    return new RazorpayProvider(env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET, env.RAZORPAY_WEBHOOK_SECRET);
  }
  if (isProduction) logger.warn('No Razorpay keys configured: using the MOCK payment gateway');
  return new MockProvider();
}

export const paymentProvider = createProvider();
export const mockProvider = paymentProvider instanceof MockProvider ? paymentProvider : null;

/** Online payment works if real keys are set, or the mock is allowed (always outside production). */
export const onlinePaymentsAvailable = () => !mockProvider || !isProduction || env.ALLOW_MOCK_PAYMENTS;
export const mockWebhookSignature = (rawBody: string) => hmacHex(MOCK_SECRET, rawBody);
