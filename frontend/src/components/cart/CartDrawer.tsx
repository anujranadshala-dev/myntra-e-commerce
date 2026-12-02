import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { X, Trash2, Tag, ShoppingBag, ArrowRight, ShieldCheck, AlertTriangle, Loader2 } from 'lucide-react';
import type { CartLine, CartLineIssue } from '@/types';
import { useAppDispatch } from '@/store/hooks';
import { setIsCartOpen } from '@/store/slices/uiSlice';
import {
  useApplyCouponMutation,
  useGetCouponsQuery,
  useRemoveCartItemMutation,
  useRemoveCouponMutation,
  useUpdateCartItemMutation,
} from '@/api/shopApi';
import { getApiError } from '@/api/baseApi';
import { useCart } from '@/hooks/useShopActions';
import { MAX_QTY_PER_ITEM } from '@/constants/catalog';
import { Modal } from '@/components/ui/Modal';
import { PriceBreakdown } from './PriceBreakdown';
import { formatPrice } from '@/utils/format';

const ISSUE_TEXT: Record<CartLineIssue, string> = {
  UNAVAILABLE: 'No longer available',
  OUT_OF_STOCK: 'Out of stock',
  INSUFFICIENT_STOCK: 'Not enough stock for this quantity',
  SIZE_UNAVAILABLE: 'This size is no longer available',
};

export const CartDrawer: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { data: cart, isLoading } = useCart();
  const { data: coupons = [] } = useGetCouponsQuery();
  const [applyCoupon, applyState] = useApplyCouponMutation();
  const [removeCoupon] = useRemoveCouponMutation();
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);

  const close = () => dispatch(setIsCartOpen(false));
  const items = cart?.items ?? [];
  const summary = cart?.summary;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    try {
      await applyCoupon(couponInput.trim()).unwrap();
      setCouponError(null);
      setCouponInput('');
    } catch (err) {
      const apiError = getApiError(err);
      setCouponError(apiError.details?.[0]?.message ?? apiError.message);
    }
  };

  const proceedToCheckout = () => {
    close();
    navigate('/checkout');
  };

  return (
    <Modal onClose={close} title="Shopping bag" variant="drawer" maxWidth="max-w-md">
      <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white">
        <div className="flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-rose-600" aria-hidden="true" />
          <p className="text-base font-extrabold text-gray-900 uppercase tracking-tight">
            Shopping Bag <span className="text-xs text-rose-600">({summary?.itemCount ?? 0} items)</span>
          </p>
        </div>
        <button
          onClick={close}
          aria-label="Close bag"
          className="p-1 text-gray-400 hover:text-gray-700 rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {isLoading ? (
          <div className="py-16 flex justify-center" role="status">
            <Loader2 className="w-6 h-6 animate-spin text-rose-600" aria-label="Loading bag" />
          </div>
        ) : items.length === 0 ? (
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
            {/* Coupons */}
            <div className="bg-rose-50/60 border border-rose-100 p-3.5 rounded-xl space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
                <Tag className="w-4 h-4 text-rose-600" aria-hidden="true" />
                <span>Apply Coupons</span>
              </div>
              {summary?.couponCode ? (
                <div className="flex items-center justify-between bg-white border border-emerald-200 rounded-lg px-3 py-2">
                  <div>
                    <p className="text-xs font-extrabold text-emerald-700">{summary.couponCode} applied</p>
                    <p className="text-[11px] text-gray-500">
                      {summary.couponMessage ?? `You save ${formatPrice(summary.couponDiscount)}`}
                    </p>
                  </div>
                  <button
                    onClick={() => removeCoupon()}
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
                      placeholder="Enter coupon code"
                      className="flex-1 min-w-0 bg-white border border-rose-200 rounded-lg px-3 py-1.5 text-xs uppercase font-semibold focus:outline-none focus:ring-1 focus:ring-rose-400"
                    />
                    <button
                      type="submit"
                      disabled={applyState.isLoading}
                      className="px-3 py-1.5 bg-rose-600 text-white font-bold text-xs uppercase rounded-lg hover:bg-rose-700 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      Apply
                    </button>
                  </form>
                  {couponError && (
                    <p role="alert" className="text-[11px] font-bold text-rose-600">
                      {couponError}
                    </p>
                  )}
                  {coupons.length > 0 && (
                    <ul className="space-y-1">
                      {coupons.map(c => (
                        <li key={c.code} className="text-[11px] text-gray-600">
                          <button
                            type="button"
                            onClick={() => setCouponInput(c.code)}
                            className="font-extrabold text-rose-700 hover:underline cursor-pointer"
                          >
                            {c.code}
                          </button>{' '}
                          · {c.description}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>

            <ul className="divide-y divide-gray-100">
              {items.map(item => (
                <CartLineRow key={item.id} item={item} onNavigate={close} />
              ))}
            </ul>

            {summary && <PriceBreakdown summary={summary} />}
          </>
        )}
      </div>

      {items.length > 0 && summary && (
        <div className="p-4 sm:p-6 border-t border-gray-100 bg-white shadow-lg">
          {!cart?.checkoutReady && (
            <p
              role="alert"
              className="mb-3 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 flex gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Some items need your attention before you can place the order.
            </p>
          )}
          <div className="flex items-center justify-between mb-3">
            <div>
              <span className="text-[10px] font-extrabold uppercase text-gray-400 block">Total Amount</span>
              <span className="text-lg font-black text-rose-600">{formatPrice(summary.totalAmount)}</span>
            </div>
            <button
              onClick={proceedToCheckout}
              disabled={!cart?.checkoutReady}
              className="px-6 py-3 bg-rose-600 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-lg hover:bg-rose-700 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span>Place Order</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[10px] text-gray-400 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            <span>Prices and stock are verified at checkout</span>
          </div>
        </div>
      )}
    </Modal>
  );
};

const CartLineRow: React.FC<{ item: CartLine; onNavigate: () => void }> = ({ item, onNavigate }) => {
  const [updateItem, updateState] = useUpdateCartItemMutation();
  const [removeItem, removeState] = useRemoveCartItemMutation();
  const [error, setError] = useState<string | null>(null);
  const p = item.product;
  const maxQty = Math.max(1, Math.min(MAX_QTY_PER_ITEM, p?.stock ?? 1));

  const changeQty = async (quantity: number) => {
    setError(null);
    try {
      await updateItem({ itemId: item.id, quantity }).unwrap();
    } catch (err) {
      setError(getApiError(err).message);
    }
  };

  return (
    <li className={`py-4 flex gap-3 ${updateState.isLoading || removeState.isLoading ? 'opacity-60' : ''}`}>
      {p ? (
        <Link to={`/product/${p.slug}`} onClick={onNavigate} className="shrink-0">
          <img
            src={p.image}
            alt={p.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-20 h-24 object-cover object-top rounded-lg bg-gray-100"
          />
        </Link>
      ) : (
        <div className="w-20 h-24 rounded-lg bg-gray-100 shrink-0" aria-hidden="true" />
      )}

      <div className="flex-1 min-w-0 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-extrabold text-xs uppercase text-gray-900">
                {p?.brand ?? 'Unavailable item'}
              </p>
              <p className="text-xs text-gray-500 font-medium truncate">
                {p?.title ?? 'This product was removed'}
              </p>
            </div>
            <button
              onClick={() => removeItem(item.id)}
              className="text-gray-400 hover:text-rose-600 p-1"
              aria-label={`Remove ${p?.title ?? 'item'} from bag`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          <div className="flex gap-2 mt-2">
            <span className="bg-gray-100 px-2 py-0.5 rounded text-[11px] font-bold text-gray-700">
              Size: {item.size}
            </span>
            {p && (
              <label className="flex items-center gap-1 bg-gray-100 px-2 py-0.5 rounded text-[11px] font-bold text-gray-700">
                <span>Qty:</span>
                <select
                  value={item.quantity}
                  onChange={e => changeQty(Number(e.target.value))}
                  disabled={updateState.isLoading}
                  className="bg-transparent font-extrabold focus:outline-none cursor-pointer"
                >
                  {Array.from({ length: Math.max(maxQty, item.quantity) }, (_, i) => i + 1).map(q => (
                    <option key={q} value={q} disabled={q > maxQty}>
                      {q}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {(item.issue || error) && (
            <p role="alert" className="text-[11px] font-bold text-amber-700 mt-1.5 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
              {error ?? ISSUE_TEXT[item.issue!]}
              {item.issue === 'INSUFFICIENT_STOCK' && p ? ` (only ${p.stock} left)` : ''}
            </p>
          )}
        </div>

        {p && (
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-bold text-xs text-gray-900">{formatPrice(p.price * item.quantity)}</span>
            {p.originalPrice > p.price && (
              <span className="text-[11px] text-gray-400 line-through font-medium">
                {formatPrice(p.originalPrice * item.quantity)}
              </span>
            )}
          </div>
        )}
      </div>
    </li>
  );
};
