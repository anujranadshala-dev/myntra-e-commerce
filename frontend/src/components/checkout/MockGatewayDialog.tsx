import React from 'react';
import { CreditCard, ShieldAlert } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import type { PaymentInstructions } from '@/types';
import { formatPrice } from '@/utils/format';

interface MockGatewayDialogProps {
  payment: PaymentInstructions;
  onResolve: (outcome: 'success' | 'failure' | 'dismiss') => void;
}

/**
 * Stand-in for Razorpay's hosted checkout when the API runs without Razorpay keys.
 * The server still issues and verifies HMAC signatures exactly like with Razorpay.
 */
export const MockGatewayDialog: React.FC<MockGatewayDialogProps> = ({ payment, onResolve }) => (
  <Modal onClose={() => onResolve('dismiss')} title="Test payment gateway" maxWidth="max-w-sm">
    <div className="p-6 space-y-4 text-center">
      <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center mx-auto">
        <CreditCard className="w-6 h-6" aria-hidden="true" />
      </div>
      <div>
        <p className="text-sm font-extrabold text-gray-900">Test Payment Gateway</p>
        <p className="text-2xl font-black text-gray-900 mt-1">{formatPrice(payment.amountPaise / 100)}</p>
        <p className="text-[11px] text-gray-500 mt-1 break-all">{payment.providerOrderId}</p>
      </div>
      <p className="flex items-start gap-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-left">
        <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
        No Razorpay keys configured on the API, so this simulated gateway is used. Add rzp_test_* keys to use
        the real Razorpay test checkout.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => onResolve('failure')}
          className="py-2.5 rounded-lg border-2 border-gray-200 text-xs font-extrabold uppercase hover:border-gray-400 cursor-pointer"
        >
          Simulate failure
        </button>
        <button
          onClick={() => onResolve('success')}
          className="py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-extrabold uppercase hover:bg-emerald-700 cursor-pointer"
        >
          Pay now
        </button>
      </div>
    </div>
  </Modal>
);
