import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { X, Smartphone, Banknote, Lock, Loader2, ArrowRight, ShoppingBag } from 'lucide-react';
import { AddressManager } from './AddressManager';
import { MockGatewayDialog } from './MockGatewayDialog';
import type { PaymentMethod } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { PriceBreakdown } from '@/components/cart/PriceBreakdown';
import { useAppSelector } from '@/store/hooks';
import {
  useAddAddressMutation,
  useDeleteAddressMutation,
  useGetAddressesQuery,
  usePlaceOrderMutation,
  type AddressInput,
} from '@/api/shopApi';
import { getApiError } from '@/api/baseApi';
import { useCart } from '@/hooks/useShopActions';
import { usePaymentFlow } from '@/hooks/usePaymentFlow';
import { formatPrice } from '@/utils/format';

const PAYMENT_OPTIONS: {
  method: PaymentMethod;
  title: string;
  subtitle: string;
  badgeClass: string;
  icon: React.ReactNode;
}[] = [
  {
    method: 'RAZORPAY',
    title: 'Pay Online (Razorpay)',
    subtitle: 'UPI, Cards, Netbanking & Wallets',
    badgeClass: 'bg-blue-600',
    icon: <Smartphone className="w-5 h-5" />,
  },
  {
    method: 'COD',
    title: 'Cash On Delivery',
    subtitle: 'Pay when your order arrives',
    badgeClass: 'bg-amber-600',
    icon: <Banknote className="w-5 h-5" />,
  },
];

/** Route component for /checkout (inside <RequireAuth>). */
export const CheckoutModal: React.FC = () => {
  const navigate = useNavigate();
  const user = useAppSelector(state => state.auth.user);
  const { data: cart, isLoading: cartLoading } = useCart();
  const { data: addresses = [], isLoading: addressesLoading } = useGetAddressesQuery();
  const [addAddress] = useAddAddressMutation();
  const [deleteAddress] = useDeleteAddressMutation();
  const [placeOrder] = usePlaceOrderMutation();
  const { pay, mockSession } = usePaymentFlow();

  const [chosenAddressId, setChosenAddressId] = useState<string | null>(null);
  const selectedAddress =
    addresses.find(a => a.id === chosenAddressId) ?? addresses.find(a => a.isDefault) ?? addresses[0] ?? null;

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('RAZORPAY');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  /**
   * One idempotency key per checkout attempt. A double-click or a network retry re-sends the same key,
   * so the server returns the original order instead of creating a second one.
   */
  const idempotencyKey = useRef(crypto.randomUUID());

  const close = () => navigate('/');

  const handleAddAddress = async (input: AddressInput) => {
    try {
      return await addAddress(input).unwrap();
    } catch (err) {
      const apiError = getApiError(err);
      throw apiError.details?.map(d => d.message) ?? [apiError.message];
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddress) {
      setErrorMessage('Please add a delivery address to continue.');
      return;
    }
    setIsProcessing(true);
    setErrorMessage('');
    try {
      const { order, payment } = await placeOrder({
        addressId: selectedAddress.id,
        paymentMethod,
        idempotencyKey: idempotencyKey.current,
      }).unwrap();

      if (!payment) {
        navigate('/orders', { replace: true, state: { placedOrderNumber: order.orderNumber } });
        return;
      }

      const outcome = await pay(order, payment, user);
      if (outcome.status === 'paid') {
        navigate('/orders', { replace: true, state: { placedOrderNumber: order.orderNumber } });
        return;
      }
      // The pending order holds the stock. A new attempt needs a new key (the server releases the old reservation).
      idempotencyKey.current = crypto.randomUUID();
      setErrorMessage(
        outcome.status === 'dismissed'
          ? 'Payment was not completed. Your items are reserved for 15 minutes. Try again or choose Cash on Delivery.'
          : outcome.message,
      );
    } catch (err) {
      const apiError = getApiError(err);
      setErrorMessage(
        apiError.code === 'OUT_OF_STOCK'
          ? `${apiError.message}. Please review your bag.`
          : (apiError.details?.[0]?.message ?? apiError.message),
      );
    } finally {
      setIsProcessing(false);
    }
  };

  if (!cartLoading && (!cart || cart.items.length === 0) && !isProcessing) {
    return (
      <Modal onClose={close} title="Checkout" maxWidth="max-w-md">
        <div className="p-10 text-center space-y-4">
          <ShoppingBag className="w-10 h-10 text-rose-500 mx-auto" aria-hidden="true" />
          <p className="text-sm font-extrabold uppercase">Your bag is empty</p>
          <button
            onClick={close}
            className="px-6 py-2.5 bg-rose-600 text-white font-bold text-xs uppercase rounded-lg hover:bg-rose-700"
          >
            Continue Shopping
          </button>
        </div>
      </Modal>
    );
  }

  const summary = cart?.summary;

  return (
    <>
      <Modal
        onClose={close}
        title="Secure checkout"
        maxWidth="max-w-3xl"
        className="max-h-[90vh] flex flex-col"
      >
        <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-emerald-700" aria-hidden="true" />
            <p className="text-base font-extrabold text-gray-900 uppercase tracking-tight">
              Secure Checkout & Payment
            </p>
          </div>
          <button
            onClick={close}
            aria-label="Close checkout"
            className="p-1 text-gray-500 hover:text-gray-700 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {addressesLoading ? (
            <Loader2 className="w-5 h-5 animate-spin text-rose-700" aria-label="Loading addresses" />
          ) : (
            <AddressManager
              addresses={addresses}
              selectedAddressId={selectedAddress?.id ?? null}
              onSelectAddress={a => setChosenAddressId(a.id)}
              onAddAddress={handleAddAddress}
              onDeleteAddress={id => deleteAddress(id).unwrap()}
            />
          )}

          <hr className="border-gray-100" />

          <fieldset className="space-y-3">
            <legend className="text-xs font-extrabold uppercase tracking-wider text-gray-900 mb-3">
              Choose Payment Method
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PAYMENT_OPTIONS.map(opt => (
                <label
                  key={opt.method}
                  className={`p-4 rounded-xl border-2 flex items-center gap-3 cursor-pointer transition-all has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-rose-300 ${
                    paymentMethod === opt.method
                      ? 'border-rose-600 bg-rose-50/40 shadow-sm'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value={opt.method}
                    checked={paymentMethod === opt.method}
                    onChange={() => setPaymentMethod(opt.method)}
                    className="sr-only"
                  />
                  <span
                    className={`w-10 h-10 rounded-lg ${opt.badgeClass} text-white flex items-center justify-center shrink-0 shadow`}
                    aria-hidden="true"
                  >
                    {opt.icon}
                  </span>
                  <span>
                    <span className="block font-extrabold text-xs text-gray-900">{opt.title}</span>
                    <span className="block text-[11px] text-gray-500">{opt.subtitle}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {summary && <PriceBreakdown summary={summary} title="Order Amount Breakdown" />}

          {errorMessage && (
            <p
              role="alert"
              className="text-xs font-bold text-rose-700 bg-rose-50 p-3 rounded-lg border border-rose-200"
            >
              {errorMessage}
            </p>
          )}
        </div>

        <div className="p-4 sm:p-6 border-t border-gray-100 bg-white flex items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-extrabold uppercase text-gray-500 block">Total Payable</span>
            <span className="text-xl font-black text-rose-700">
              {summary ? formatPrice(summary.totalAmount) : '–'}
            </span>
          </div>
          <button
            onClick={handlePlaceOrder}
            disabled={isProcessing || !selectedAddress || !cart?.checkoutReady}
            className="px-6 sm:px-8 py-3.5 bg-rose-600 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-xl hover:bg-rose-700 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Processing…</span>
              </>
            ) : (
              <>
                <span>
                  {paymentMethod === 'COD'
                    ? 'Place Order'
                    : `Pay ${summary ? formatPrice(summary.totalAmount) : ''}`}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </Modal>

      {mockSession && <MockGatewayDialog payment={mockSession.payment} onResolve={mockSession.resolve} />}
    </>
  );
};
