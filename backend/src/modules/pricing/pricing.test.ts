import { describe, expect, it } from 'vitest';
import { COUPONS, DELIVERY_FEE, FREE_DELIVERY_THRESHOLD, computePriceSummary } from './pricing.js';

const line = (price: number, originalPrice = price * 2, quantity = 1) => ({ price, originalPrice, quantity });
const flat = COUPONS.find(c => c.type === 'flat')!;
const pct = COUPONS.find(c => c.type === 'percent')!;

describe('computePriceSummary', () => {
  it('charges delivery below the threshold and waives it at/above', () => {
    expect(computePriceSummary([line(FREE_DELIVERY_THRESHOLD - 1)], null).deliveryFee).toBe(DELIVERY_FEE);
    expect(computePriceSummary([line(FREE_DELIVERY_THRESHOLD)], null).deliveryFee).toBe(0);
    expect(computePriceSummary([], null).deliveryFee).toBe(0);
  });

  it('computes MRP, discount and total across quantities', () => {
    const s = computePriceSummary([line(500, 1000, 2), line(300, 300, 1)], null);
    expect(s).toMatchObject({
      itemCount: 3,
      totalMRP: 2300,
      subtotal: 1300,
      discountOnMRP: 1000,
      totalAmount: 1300,
    });
  });

  it('flat coupon applies only from its minimum order value, with a helpful message below it', () => {
    const below = computePriceSummary([line(flat.minOrderValue - 100)], flat.code);
    expect(below.couponDiscount).toBe(0);
    expect(below.couponMessage).toMatch(/Add items worth ₹100 more/);
    expect(computePriceSummary([line(flat.minOrderValue)], flat.code).couponDiscount).toBe(flat.value);
  });

  it('percent coupon is capped at maxDiscount; codes are case-insensitive; unknown codes are ignored', () => {
    expect(computePriceSummary([line(100_000)], pct.code.toLowerCase()).couponDiscount).toBe(pct.maxDiscount);
    expect(computePriceSummary([line(5000)], 'BOGUS')).toMatchObject({ couponCode: null, couponDiscount: 0 });
  });
});
