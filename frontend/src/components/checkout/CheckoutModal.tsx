import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { X, CreditCard, Smartphone, Banknote, Lock, Loader2, ArrowRight, ShoppingBag } from 'lucide-react';
import { AddressManager } from './AddressManager';
import { Address, PaymentDetails } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { PriceBreakdown } from '@/components/cart/PriceBreakdown';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectPriceSummary } from '@/store/selectors/cartSelector';
import { setAddresses } from '@/store/slices/authSlice';
import { placeOrder } from '@/store/slices/orderSlice';
import { buildMockOrder } from '@/services/mockOrders';
import { formatPrice } from '@/utils/format';

type PaymentMethod = PaymentDetails['method'];

const PAYMENT_OPTIONS: {
  method: PaymentMethod;
  title: string;
  subtitle: string;
  badgeClass: string;
  icon: React.ReactNode;
}[] = [
  { method: 'Razorpay', title: 'Razorpay', subtitle: 'UPI, Cards, Netbanking & Wallets', badgeClass: 'bg-blue-600', icon: 'RZP' },
  { method: 'Stripe', title: 'Card Payment', subtitle: 'Visa, Mastercard, Amex', badgeClass: 'bg-indigo-600', icon: <CreditCard className="w-5 h-5" /> },
  { method: 'UPI', title: 'Google Pay / PhonePe UPI', subtitle: 'Instant QR scan & pay', badgeClass: 'bg-emerald-600', icon: <Smartphone className="w-5 h-5" /> },
  { method: 'COD', title: 'Cash On Delivery', subtitle: 'Pay when your order arrives', badgeClass: 'bg-amber-600', icon: <Banknote className="w-5 h-5" /> },
];

const PAYMENT_SIMULATION_MS = 1200;

export const CheckoutModal: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector(state => state.auth.user)!; // guaranteed by <RequireAuth>
  const cartItems = useAppSelector(state => state.cart.cartItems);
  const priceSummary = useAppSelector(selectPriceSummary);

  const addresses = user.addresses;
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    (addresses.find(a => a.isDefault) ?? addresses[0])?.id ?? null,
  );
  const selectedAddress = addresses.find(a => a.id === selectedAddressId) ?? null;

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Razorpay');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const close = () => navigate('/');

  const handleSaveAddresses = (updated: Address[]) => {
    dispatch(setAddresses(updated));
    if (!updated.some(a => a.id === selectedAddressId)) setSelectedAddressId(updated[0]?.id ?? null);
  };

  const handlePayAndPlaceOrder = async () => {
    if (!selectedAddress) {
      setErrorMessage('Please select or add a delivery address to proceed.');
      return;
    }
    setIsProcessing(true);
    setErrorMessage('');

    // Simulated gateway latency. Phase 3 replaces this with the Razorpay checkout + server verification.
    await new Promise(resolve => setTimeout(resolve, PAYMENT_SIMULATION_MS));

    const order = buildMockOrder({
      userId: user.id,
      items: cartItems,
      address: selectedAddress,
      paymentMethod,
      summary: priceSummary,
    });
    dispatch(placeOrder(order)); // also clears the cart (see cartSlice extraReducers)
    navigate('/orders', { replace: true });
  };

  if (cartItems.length === 0 && !isProcessing) {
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

  return (
    <Modal onClose={close} title="Secure checkout" maxWidth="max-w-3xl" className="max-h-[90vh] flex flex-col">
      {/* Header */}
      <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white">
        <div className="flex items-center gap-2">
          <Lock className="w-5 h-5 text-emerald-600" aria-hidden="true" />
          <p className="text-base font-extrabold text-gray-900 uppercase tracking-tight">Secure Checkout & Payment</p>
        </div>
        <button onClick={close} aria-label="Close checkout" className="p-1 text-gray-400 hover:text-gray-700 rounded-lg">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
        <AddressManager
          addresses={addresses}
          selectedAddressId={selectedAddressId}
          onSelectAddress={address => setSelectedAddressId(address.id)}
          onSaveAddresses={handleSaveAddresses}
        />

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
                  className={`w-10 h-10 rounded-lg ${opt.badgeClass} text-white font-black text-xs flex items-center justify-center shrink-0 shadow`}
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

        <PriceBreakdown summary={priceSummary} title="Order Amount Breakdown" />

        {errorMessage && (
          <p role="alert" className="text-xs font-bold text-rose-600 bg-rose-50 p-3 rounded-lg border border-rose-200">
            {errorMessage}
          </p>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 sm:p-6 border-t border-gray-100 bg-white flex items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-extrabold uppercase text-gray-400 block">Total Payable</span>
          <span className="text-xl font-black text-rose-600">{formatPrice(priceSummary.totalAmount)}</span>
        </div>

        <button
          onClick={handlePayAndPlaceOrder}
          disabled={isProcessing || !selectedAddress}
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
                {paymentMethod === 'COD' ? 'Place Order' : `Pay ${formatPrice(priceSummary.totalAmount)}`}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </Modal>
  );
};
