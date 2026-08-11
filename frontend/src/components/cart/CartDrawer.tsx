import React, { useState } from 'react';
import { CartItem } from '../../types';
import { X, Trash2, Tag, ShoppingBag, ArrowRight, ShieldCheck } from 'lucide-react';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onProceedToCheckout: () => void;
  cartItems: CartItem[];
  onUpdateQuantity: (id: string, qty: number) => void;
  onRemoveFromCart: (id: string) => void;
  priceSummary: {
    totalMRP: number;
    discountOnMRP: number;
    couponDiscount: number;
    deliveryFee: number;
    totalAmount: number;
    itemCount: number;
  };
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  onProceedToCheckout,
  cartItems,
  onUpdateQuantity,
  onRemoveFromCart,
  priceSummary,
}) => {
  if (!isOpen) return null;

  const [couponInput, setCouponInput] = useState('');
  const [couponMessage, setCouponMessage] = useState<{ success: boolean; text: string } | null>(null);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput) return;
    if (couponInput.toUpperCase() === 'MYNTRA50' || couponInput.toUpperCase() === 'VOGUE200') {
      setCouponMessage({ success: true, text: 'Coupon code applied successfully!' });
    } else {
      setCouponMessage({ success: false, text: 'Invalid coupon code' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden font-sans">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity" onClick={onClose} />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-300">
          
          {/* Header */}
          <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-rose-600" />
              <h2 className="text-base font-extrabold text-gray-900 uppercase tracking-tight">
                Shopping Bag <span className="text-xs text-rose-600">({priceSummary.itemCount} items)</span>
              </h2>
            </div>
            <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-700 rounded-lg">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {cartItems.length === 0 ? (
              <div className="py-16 text-center space-y-4">
                <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <h3 className="text-sm font-extrabold text-gray-900 uppercase tracking-wide">Your Bag is Empty</h3>
                <p className="text-xs text-gray-500 max-w-xs mx-auto">
                  There is nothing in your bag. Let's add some cool fashion items!
                </p>
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 bg-rose-600 text-white font-bold text-xs uppercase tracking-wider rounded-lg hover:bg-rose-700 shadow cursor-pointer"
                >
                  Start Shopping
                </button>
              </div>
            ) : (
              <>
                {/* Coupon Box */}
                <div className="bg-rose-50/60 border border-rose-100 p-3.5 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
                      <Tag className="w-4 h-4 text-rose-600" />
                      <span>Apply Coupons</span>
                    </div>
                  </div>

                  <form onSubmit={handleApplyCoupon} className="flex gap-2">
                      <input
                        type="text"
                        value={couponInput}
                        onChange={e => setCouponInput(e.target.value)}
                        placeholder="Try MYNTRA200 or FASHION15"
                        className="flex-1 bg-white border border-rose-200 rounded-lg px-3 py-1.5 text-xs uppercase font-semibold focus:outline-none focus:ring-1 focus:ring-rose-400"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 bg-rose-600 text-white font-bold text-xs uppercase rounded-lg hover:bg-rose-700 transition-colors cursor-pointer"
                      >
                        Apply
                      </button>
                    </form>

                  {couponMessage && (
                    <p className={`text-[11px] font-bold ${couponMessage.success ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {couponMessage.text}
                    </p>
                  )}
                </div>

                {/* Items */}
                <div className="divide-y divide-gray-100">
                  {cartItems.map(item => (
                    <div key={item.id} className="py-4 flex gap-3 group">
                      <img
                        src={item.product.images[0]}
                        alt={item.product.title}
                        referrerPolicy="no-referrer"
                        className="w-20 h-24 object-cover object-top rounded-lg bg-gray-100 shrink-0"
                      />

                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between">
                            <div>
                              <h4 className="font-extrabold text-xs uppercase text-gray-900">{item.product.brand}</h4>
                              <p className="text-xs text-gray-500 font-medium truncate max-w-[180px]">{item.product.title}</p>
                            </div>
                            <button
                              onClick={() => onRemoveFromCart(item.id)}
                              className="text-gray-400 hover:text-rose-600 p-1"
                              title="Remove"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Size & Quantity dropdowns */}
                          <div className="flex gap-2 mt-2">
                            <div className="flex items-center gap-1 bg-gray-100 px-2 py-0.5 rounded text-[11px] font-bold text-gray-700">
                              <span>Size: {item.size}</span>
                            </div>

                            <div className="flex items-center gap-1 bg-gray-100 px-2 py-0.5 rounded text-[11px] font-bold text-gray-700">
                              <span>Qty:</span>
                              <select
                                value={item.quantity}
                                onChange={e => onUpdateQuantity(item.id, Number(e.target.value))}
                                className="bg-transparent font-extrabold focus:outline-none cursor-pointer"
                              >
                                {[1, 2, 3, 4, 5].map(q => (
                                  <option key={q} value={q}>{q}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* Price */}
                        <div className="mt-2 flex items-baseline gap-2">
                          <span className="font-bold text-xs text-gray-900">₹{item.product.price * item.quantity}</span>
                          {item.product.originalPrice > item.product.price && (
                            <span className="text-[11px] text-gray-400 line-through font-medium">
                              ₹{item.product.originalPrice * item.quantity}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Price Breakdown */}
                <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 space-y-2.5 text-xs text-gray-700 pt-3">
                  <h4 className="font-extrabold text-gray-900 uppercase text-[11px] tracking-wider mb-2">
                    Price Details ({priceSummary.itemCount} Items)
                  </h4>
                  <div className="flex justify-between">
                    <span>Total MRP</span>
                    <span className="font-semibold text-gray-900">₹{priceSummary.totalMRP}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Discount on MRP</span>
                    <span>-₹{priceSummary.discountOnMRP}</span>
                  </div>
                  {priceSummary.couponDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Coupon Discount</span>
                      <span>-₹{priceSummary.couponDiscount}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Convenience / Delivery Fee</span>
                    <span>{priceSummary.deliveryFee === 0 ? <span className="text-emerald-700 font-extrabold uppercase text-[10px]">FREE</span> : `₹${priceSummary.deliveryFee}`}</span>
                  </div>
                  <hr className="border-gray-200" />
                  <div className="flex justify-between text-sm font-extrabold text-gray-900 pt-1">
                    <span>Total Amount</span>
                    <span className="text-rose-600">₹{priceSummary.totalAmount}</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Checkout Footer */}
          {cartItems.length > 0 && (
            <div className="p-4 sm:p-6 border-t border-gray-100 bg-white sticky bottom-0 z-10 shadow-lg">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <span className="text-[10px] font-extrabold uppercase text-gray-400 block">Total Amount</span>
                  <span className="text-lg font-black text-rose-600">₹{priceSummary.totalAmount}</span>
                </div>
                <button
                  onClick={() => {
                    onClose();
                    onProceedToCheckout();
                  }}
                  className="px-6 py-3 bg-rose-600 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-lg hover:bg-rose-700 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <span>Place Order</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center justify-center gap-1.5 text-[10px] text-gray-400 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>100% Secure Checkout with Razorpay & Stripe</span>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
