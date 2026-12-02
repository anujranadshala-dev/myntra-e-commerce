/**
 * The single source of truth for money. The client only *displays* these numbers. Checkout recomputes
 * everything here from current DB prices, so a tampered request can't change what the customer pays.
 */

export const FREE_DELIVERY_THRESHOLD = 999;
export const DELIVERY_FEE = 99;
export const MAX_QTY_PER_ITEM = 5;

export interface Coupon {
  code: string;
  description: string;
  type: 'flat' | 'percent';
  value: number;
  minOrderValue: number;
  maxDiscount?: number;
}

export const COUPONS: readonly Coupon[] = [
  {
    code: 'MYNTRA200',
    description: 'Flat ₹200 off on orders above ₹1999',
    type: 'flat',
    value: 200,
    minOrderValue: 1999,
  },
  {
    code: 'FASHION15',
    description: '15% off (up to ₹500) on orders above ₹999',
    type: 'percent',
    value: 15,
    minOrderValue: 999,
    maxDiscount: 500,
  },
];

export const findCoupon = (code: string | null | undefined) =>
  code ? (COUPONS.find(c => c.code === code.trim().toUpperCase()) ?? null) : null;

export interface PricedLine {
  price: number;
  originalPrice: number;
  quantity: number;
}

export interface PriceSummary {
  itemCount: number;
  totalMRP: number;
  discountOnMRP: number;
  subtotal: number;
  couponCode: string | null;
  couponDiscount: number;
  /** Why an applied coupon currently gives no discount (e.g. below its minimum order value). */
  couponMessage: string | null;
  deliveryFee: number;
  totalAmount: number;
}

export function computeCouponDiscount(coupon: Coupon | null, subtotal: number): number {
  if (!coupon || subtotal < coupon.minOrderValue) return 0;
  const raw = coupon.type === 'flat' ? coupon.value : Math.round((subtotal * coupon.value) / 100);
  return Math.min(raw, coupon.maxDiscount ?? Infinity, subtotal);
}

export function computePriceSummary(lines: PricedLine[], couponCode: string | null): PriceSummary {
  const totalMRP = lines.reduce((s, l) => s + Math.max(l.originalPrice, l.price) * l.quantity, 0);
  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);
  const coupon = findCoupon(couponCode);
  const couponDiscount = computeCouponDiscount(coupon, subtotal);
  const deliveryFee = lines.length === 0 || subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;

  return {
    itemCount: lines.reduce((s, l) => s + l.quantity, 0),
    totalMRP,
    discountOnMRP: totalMRP - subtotal,
    subtotal,
    couponCode: coupon?.code ?? null,
    couponDiscount,
    couponMessage:
      coupon && couponDiscount === 0
        ? `Add items worth ₹${coupon.minOrderValue - subtotal} more to use ${coupon.code}`
        : null,
    deliveryFee,
    totalAmount: Math.max(0, subtotal - couponDiscount + deliveryFee),
  };
}
