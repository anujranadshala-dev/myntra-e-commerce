import { useCallback, useState } from 'react';
import type { Order, PaymentInstructions, User } from '@/types';
import { useMockGatewayPayMutation, useVerifyPaymentMutation, type GatewayResult } from '@/api/shopApi';
import { getApiError } from '@/api/baseApi';
import { loadScript } from '@/utils/loadScript';

const RAZORPAY_CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description?: string;
  prefill?: { name?: string; email?: string; contact?: string };
  theme?: { color?: string };
  handler: (response: GatewayResult) => void;
  modal?: { ondismiss?: () => void };
}
declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
      on: (event: string, cb: () => void) => void;
    };
  }
}

export type PaymentOutcome =
  { status: 'paid'; order: Order } | { status: 'dismissed' } | { status: 'failed'; message: string };

/**
 * Drives the online-payment step for an order that is PENDING_PAYMENT:
 *  - provider "razorpay": opens Razorpay Checkout (test mode with rzp_test_* keys)
 *  - provider "mock": shows our own simulated gateway dialog (API running without Razorpay keys)
 * In both cases the gateway's signed response is sent to the API, which verifies the HMAC.
 * Nothing is trusted from the browser.
 */
export function usePaymentFlow() {
  const [verifyPayment] = useVerifyPaymentMutation();
  const [mockGatewayPay] = useMockGatewayPayMutation();
  /** Set while the mock gateway dialog is open: the UI renders <MockGatewayDialog> from it. */
  const [mockSession, setMockSession] = useState<{
    payment: PaymentInstructions;
    resolve: (outcome: 'success' | 'failure' | 'dismiss') => void;
  } | null>(null);

  const verify = useCallback(
    async (orderId: string, result: GatewayResult): Promise<PaymentOutcome> => {
      try {
        const order = await verifyPayment({ orderId, ...result }).unwrap();
        return { status: 'paid', order };
      } catch (err) {
        return { status: 'failed', message: getApiError(err).message };
      }
    },
    [verifyPayment],
  );

  const pay = useCallback(
    async (order: Order, payment: PaymentInstructions, user: User | null): Promise<PaymentOutcome> => {
      if (payment.provider === 'mock') {
        const choice = await new Promise<'success' | 'failure' | 'dismiss'>(resolve =>
          setMockSession({ payment, resolve }),
        );
        setMockSession(null);
        if (choice === 'dismiss') return { status: 'dismissed' };
        try {
          const result = await mockGatewayPay({
            providerOrderId: payment.providerOrderId,
            outcome: choice,
          }).unwrap();
          return verify(order.id, result);
        } catch (err) {
          return { status: 'failed', message: getApiError(err).message };
        }
      }

      await loadScript(RAZORPAY_CHECKOUT_SRC);
      if (!window.Razorpay) return { status: 'failed', message: 'Could not load the payment gateway.' };
      return new Promise<PaymentOutcome>(resolve => {
        const checkout = new window.Razorpay!({
          key: payment.keyId,
          amount: payment.amountPaise,
          currency: payment.currency,
          order_id: payment.providerOrderId,
          name: 'Myntra Clone',
          description: `Order ${order.orderNumber}`,
          prefill: { name: user?.name, email: user?.email, contact: order.shippingAddress.mobile },
          theme: { color: '#ff3f6c' },
          handler: response => void verify(order.id, response).then(resolve),
          modal: { ondismiss: () => resolve({ status: 'dismissed' }) },
        });
        checkout.open();
      });
    },
    [mockGatewayPay, verify],
  );

  return { pay, mockSession };
}
