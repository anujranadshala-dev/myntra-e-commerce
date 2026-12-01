import { createSelector } from '@reduxjs/toolkit';
import { CartItem, Coupon, PriceSummary } from '@/types';
import { COUPONS, DELIVERY_FEE, FREE_DELIVERY_THRESHOLD } from '@/constants/catalog';
import type { RootState } from '../store';

const selectCartItems = (state: RootState) => state.cart.cartItems;
const selectCouponCode = (state: RootState) => state.cart.appliedCouponCode;

export const selectAppliedCoupon = createSelector(
  [selectCouponCode],
  code => COUPONS.find(c => c.code === code) ?? null,
);

export function computeCouponDiscount(coupon: Coupon | null, subtotal: number): number {
  if (!coupon || subtotal < coupon.minOrderValue) return 0;
  const raw = coupon.type === 'flat' ? coupon.value : Math.round((subtotal * coupon.value) / 100);
  return Math.min(raw, coupon.maxDiscount ?? Infinity, subtotal);
}

export function computePriceSummary(items: CartItem[], coupon: Coupon | null): PriceSummary {
  const totalMRP = items.reduce((s, i) => s + (i.product.originalPrice || i.product.price) * i.quantity, 0);
  const subtotal = items.reduce((s, i) => s + i.product.price * i.quantity, 0);
  const couponDiscount = computeCouponDiscount(coupon, subtotal);
  const deliveryFee = items.length === 0 || subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
  return {
    totalMRP,
    discountOnMRP: totalMRP - subtotal,
    couponDiscount,
    deliveryFee,
    totalAmount: Math.max(0, subtotal - couponDiscount + deliveryFee),
    itemCount: items.reduce((s, i) => s + i.quantity, 0),
  };
}

export const selectPriceSummary = createSelector([selectCartItems, selectAppliedCoupon], computePriceSummary);
