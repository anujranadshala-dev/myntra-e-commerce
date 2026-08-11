import React, { useState, useEffect } from 'react';
import { AddressManager } from './AddressManager';
import { Address, Order, CartItem, User } from '../../types';
import { X, ShieldCheck, CreditCard, Smartphone, Banknote, CheckCircle, Lock, Loader2, ArrowRight } from 'lucide-react';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderSuccess: (order: Order) => void;
  cartItems: CartItem[];
  priceSummary: {
    totalMRP: number;
    discountOnMRP: number;
    couponDiscount: number;
    deliveryFee: number;
    totalAmount: number;
    itemCount: number;
  };
  user: User | null;
  onClearCart: () => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  onOrderSuccess,
  cartItems,
  priceSummary,
  user,
  onClearCart,
}) => {
  if (!isOpen) return null;

  const defaultAddresses: Address[] = user?.addresses || [];

  const [addresses, setAddresses] = useState<Address[]>(defaultAddresses);
  const [selectedAddress, setSelectedAddress] = useState<Address | null>(
    addresses.find(a => a.isDefault) || addresses[0] || null
  );

  const [paymentMethod, setPaymentMethod] = useState<'Razorpay' | 'Stripe' | 'UPI' | 'COD'>('Razorpay');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSaveAddresses = async (updated: Address[]) => {
    setAddresses(updated);
    if (!selectedAddress || !updated.find(a => a.id === selectedAddress.id)) {
      setSelectedAddress(updated[0] || null);
    }
  };

  const handlePayAndPlaceOrder = () => {
    if (!selectedAddress) {
      setErrorMessage('Please select or add a delivery address to proceed.');
      return;
    }

    setIsProcessing(true);
    setErrorMessage('');

    setTimeout(() => {
      const orderItems = cartItems.map(item => ({
        productId: item.productId,
        title: item.product.title,
        brand: item.product.brand,
        image: item.product.images[0],
        price: item.product.price,
        originalPrice: item.product.originalPrice || item.product.price,
        size: item.size,
        quantity: item.quantity,
      }));

      const newOrder: Order = {
        id: `ORD-${Math.floor(100000 + Math.random() * 900000)}`,
        userId: user?.id || 'guest',
        items: orderItems,
        shippingAddress: selectedAddress,
        paymentDetails: {
          paymentId: `PAY-${Date.now()}`,
          method: paymentMethod,
          status: 'Success',
          transactionRef: `TXN-${Date.now()}`,
        },
        orderStatus: 'Placed',
        statusHistory: [
          {
            status: 'Placed',
            timestamp: new Date().toISOString(),
            note: 'Order confirmed by buyer.',
          },
        ],
        totalMRP: priceSummary.totalMRP,
        discountOnMRP: priceSummary.discountOnMRP,
        couponDiscount: priceSummary.couponDiscount,
        deliveryFee: priceSummary.deliveryFee,
        totalAmount: priceSummary.totalAmount,
        estimatedDeliveryDate: new Date(Date.now() + 86400000 * 3).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        createdAt: new Date().toISOString(),
      };

      onClearCart();
      setIsProcessing(false);
      onClose();
      onOrderSuccess(newOrder);
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto font-sans">
      <div className="bg-white rounded-2xl max-w-3xl w-full my-8 overflow-hidden shadow-2xl border border-gray-100 relative text-gray-900 max-h-[90vh] flex flex-col">
        
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-extrabold text-gray-900 uppercase tracking-tight">
              Secure Checkout & Payment
            </h2>
          </div>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          
          {/* Address Section */}
          <AddressManager
            addresses={addresses}
            selectedAddressId={selectedAddress?.id || null}
            onSelectAddress={setSelectedAddress}
            onSaveAddresses={handleSaveAddresses}
          />

          <hr className="border-gray-100" />

          {/* Payment Method Selector */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-gray-900">Choose Payment Method</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              
              {/* Razorpay Option */}
              <div
                onClick={() => setPaymentMethod('Razorpay')}
                className={`p-4 rounded-xl border-2 flex items-center gap-3 cursor-pointer transition-all ${
                  paymentMethod === 'Razorpay'
                    ? 'border-rose-600 bg-rose-50/40 shadow-sm'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-blue-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow">
                  RZP
                </div>
                <div>
                  <p className="font-extrabold text-xs text-gray-900">Razorpay Payment</p>
                  <p className="text-[11px] text-gray-500">UPI, Cards, Netbanking & Wallets</p>
                </div>
              </div>

              {/* Stripe Option */}
              <div
                onClick={() => setPaymentMethod('Stripe')}
                className={`p-4 rounded-xl border-2 flex items-center gap-3 cursor-pointer transition-all ${
                  paymentMethod === 'Stripe'
                    ? 'border-rose-600 bg-rose-50/40 shadow-sm'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-extrabold text-xs text-gray-900">Stripe Card Gateway</p>
                  <p className="text-[11px] text-gray-500">Visa, Mastercard, Amex Cards</p>
                </div>
              </div>

              {/* Instant UPI */}
              <div
                onClick={() => setPaymentMethod('UPI')}
                className={`p-4 rounded-xl border-2 flex items-center gap-3 cursor-pointer transition-all ${
                  paymentMethod === 'UPI'
                    ? 'border-rose-600 bg-rose-50/40 shadow-sm'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-extrabold text-xs text-gray-900">Google Pay / PhonePe UPI</p>
                  <p className="text-[11px] text-gray-500">Instant QR scan & pay</p>
                </div>
              </div>

              {/* COD Option */}
              <div
                onClick={() => setPaymentMethod('COD')}
                className={`p-4 rounded-xl border-2 flex items-center gap-3 cursor-pointer transition-all ${
                  paymentMethod === 'COD'
                    ? 'border-rose-600 bg-rose-50/40 shadow-sm'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-amber-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-extrabold text-xs text-gray-900">Cash On Delivery (COD)</p>
                  <p className="text-[11px] text-gray-500">Pay cash upon doorstep delivery</p>
                </div>
              </div>

            </div>
          </div>

          {/* Order Snapshot & Price Summary */}
          <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-2">
            <h3 className="text-xs font-extrabold uppercase text-gray-900">Order Amount Breakdown</h3>
            <div className="flex justify-between text-xs text-gray-600">
              <span>Subtotal ({priceSummary.itemCount} items)</span>
              <span>₹{priceSummary.totalMRP}</span>
            </div>
            <div className="flex justify-between text-xs text-emerald-700 font-semibold">
              <span>Discount Savings</span>
              <span>-₹{priceSummary.discountOnMRP + priceSummary.couponDiscount}</span>
            </div>
            <div className="flex justify-between text-xs text-gray-600">
              <span>Delivery Charges</span>
              <span>{priceSummary.deliveryFee === 0 ? 'FREE' : `₹${priceSummary.deliveryFee}`}</span>
            </div>
            <hr className="border-gray-200" />
            <div className="flex justify-between text-sm font-extrabold text-gray-900 pt-1">
              <span>Payable Amount</span>
              <span className="text-rose-600 text-base">₹{priceSummary.totalAmount}</span>
            </div>
          </div>

          {errorMessage && (
            <p className="text-xs font-bold text-rose-600 bg-rose-50 p-3 rounded-lg border border-rose-200">
              {errorMessage}
            </p>
          )}

        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-6 border-t border-gray-100 bg-white sticky bottom-0 z-20 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold uppercase text-gray-400 block">Total Payable</span>
            <span className="text-xl font-black text-rose-600">₹{priceSummary.totalAmount}</span>
          </div>

          <button
            onClick={handlePayAndPlaceOrder}
            disabled={isProcessing || !selectedAddress}
            className="px-8 py-3.5 bg-rose-600 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-xl hover:bg-rose-700 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Processing Order...</span>
              </>
            ) : (
              <>
                <span>Pay ₹{priceSummary.totalAmount} & Place Order</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};
