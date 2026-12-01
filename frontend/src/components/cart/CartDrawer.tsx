import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { X, Trash2, Tag, ShoppingBag, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { applyCoupon, removeFromCart, setIsCartOpen, updateQuantity } from '@/store/slices/cartSlice';
import { selectAppliedCoupon, selectPriceSummary } from '@/store/selectors/cartSelector';
import { COUPONS, MAX_QTY_PER_ITEM } from '@/constants/catalog';
import { Modal } from '@/components/ui/Modal';
import { PriceBreakdown } from './PriceBreakdown';
import { formatPrice } from '@/utils/format';

export const CartDrawer: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const cartItems = useAppSelector(state => state.cart.cartItems);
  const priceSummary = useAppSelector(selectPriceSummary);
  const appliedCoupon = useAppSelector(selectAppliedCoupon);

  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);

  const close = () => dispatch(setIsCartOpen(false));
  const subtotal = priceSummary.totalMRP - priceSummary.discountOnMRP;

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const coupon = COUPONS.find(c => c.code === code);
    if (!coupon) {
      setCouponError('Invalid coupon code.');
      return;
    }
    if (subtotal < coupon.minOrderValue) {
      setCouponError(`Add items worth ${formatPrice(coupon.minOrderValue - subtotal)} more to use ${code}.`);
      return;
    }
    dispatch(applyCoupon(code));
    setCouponError(null);
    setCouponInput('');
  };

  const proceedToCheckout = () => {
    close();
    navigate('/checkout');
  };

  return (
    <Modal onClose={close} title="Shopping bag" variant="drawer" maxWidth="max-w-md">
      {/* Header */}
      <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white">
        <div className="flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-rose-600" aria-hidden="true" />
          <p className="text-base font-extrabold text-gray-900 uppercase tracking-tight">
            Shopping Bag <span className="text-xs text-rose-600">({priceSummary.itemCount} items)</span>
          </p>
        </div>
        <button onClick={close} aria-label="Close bag" className="p-1 text-gray-400 hover:text-gray-700 rounded-lg">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {cartItems.length === 0 ? (
          <div className="py-16 text-center space-y-4">
            <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto">
              <ShoppingBag className="w-8 h-8" aria-hidden="true" />
            </div>
            <p className="text-sm font-extrabold text-gray-900 uppercase tracking-wide">Your Bag is Empty</p>
            <p className="text-xs text-gray-500 max-w-xs mx-auto">
              There is nothing in your bag. Let's add some cool fashion items!
            </p>
            <button
              onClick={close}
              className="px-6 py-2.5 bg-rose-600 text-white font-bold text-xs uppercase tracking-wider rounded-lg hover:bg-rose-700 shadow cursor-pointer"
            >
              Start Shopping
            </button>
          </div>
        ) : (
          <>
            {/* Coupon Box */}
            <div className="bg-rose-50/60 border border-rose-100 p-3.5 rounded-xl space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
                <Tag className="w-4 h-4 text-rose-600" aria-hidden="true" />
                <span>Apply Coupons</span>
              </div>

              {appliedCoupon ? (
                <div className="flex items-center justify-between bg-white border border-emerald-200 rounded-lg px-3 py-2">
                  <div>
                    <p className="text-xs font-extrabold text-emerald-700">{appliedCoupon.code} applied</p>
                    <p className="text-[11px] text-gray-500">
                      {priceSummary.couponDiscount > 0
                        ? `You save ${formatPrice(priceSummary.couponDiscount)}`
                        : `Add items worth ${formatPrice(appliedCoupon.minOrderValue - subtotal)} more to unlock`}
                    </p>
                  </div>
                  <button
                    onClick={() => dispatch(applyCoupon(null))}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <>
                  <form onSubmit={handleApplyCoupon} className="flex gap-2">
                    <input
                      type="text"
                      aria-label="Coupon code"
                      value={couponInput}
                      onChange={e => {
                        setCouponInput(e.target.value);
                        setCouponError(null);
                      }}
                      placeholder={`Try ${COUPONS.map(c => c.code).join(' or ')}`}
                      className="flex-1 min-w-0 bg-white border border-rose-200 rounded-lg px-3 py-1.5 text-xs uppercase font-semibold focus:outline-none focus:ring-1 focus:ring-rose-400"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 bg-rose-600 text-white font-bold text-xs uppercase rounded-lg hover:bg-rose-700 transition-colors cursor-pointer"
                    >
                      Apply
                    </button>
                  </form>
                  {couponError && (
                    <p role="alert" className="text-[11px] font-bold text-rose-600">
                      {couponError}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Items */}
            <ul className="divide-y divide-gray-100">
              {cartItems.map(item => (
                <li key={item.id} className="py-4 flex gap-3 group">
                  <img
                    src={item.product.images[0]}
                    alt={item.product.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-20 h-24 object-cover object-top rounded-lg bg-gray-100 shrink-0"
                  />

                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-extrabold text-xs uppercase text-gray-900">{item.product.brand}</p>
                          <p className="text-xs text-gray-500 font-medium truncate">{item.product.title}</p>
                        </div>
                        <button
                          onClick={() => dispatch(removeFromCart(item.id))}
                          className="text-gray-400 hover:text-rose-600 p-1"
                          aria-label={`Remove ${item.product.title} from bag`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex gap-2 mt-2">
                        <span className="bg-gray-100 px-2 py-0.5 rounded text-[11px] font-bold text-gray-700">
                          Size: {item.size}
                        </span>
                        <label className="flex items-center gap-1 bg-gray-100 px-2 py-0.5 rounded text-[11px] font-bold text-gray-700">
                          <span>Qty:</span>
                          <select
                            value={item.quantity}
                            onChange={e =>
                              dispatch(updateQuantity({ id: item.id, quantity: Number(e.target.value) }))
                            }
                            className="bg-transparent font-extrabold focus:outline-none cursor-pointer"
                          >
                            {Array.from({ length: MAX_QTY_PER_ITEM }, (_, i) => i + 1).map(q => (
                              <option key={q} value={q}>
                                {q}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    </div>

                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="font-bold text-xs text-gray-900">
                        {formatPrice(item.product.price * item.quantity)}
                      </span>
                      {item.product.originalPrice > item.product.price && (
                        <span className="text-[11px] text-gray-400 line-through font-medium">
                          {formatPrice(item.product.originalPrice * item.quantity)}
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <PriceBreakdown summary={priceSummary} />
          </>
        )}
      </div>

      {/* Checkout Footer */}
      {cartItems.length > 0 && (
        <div className="p-4 sm:p-6 border-t border-gray-100 bg-white shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <div>
              <span className="text-[10px] font-extrabold uppercase text-gray-400 block">Total Amount</span>
              <span className="text-lg font-black text-rose-600">{formatPrice(priceSummary.totalAmount)}</span>
            </div>
            <button
              onClick={proceedToCheckout}
              className="px-6 py-3 bg-rose-600 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-lg hover:bg-rose-700 transition-all flex items-center gap-2 cursor-pointer"
            >
              <span>Place Order</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[10px] text-gray-400 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            <span>100% Secure Checkout</span>
          </div>
        </div>
      )}
    </Modal>
  );
};
