import React from 'react';
import { PriceSummary } from '@/types';
import { formatPrice } from '@/utils/format';

/** Shared by the cart drawer and checkout so the numbers are rendered the same way everywhere. */
export const PriceBreakdown: React.FC<{ summary: PriceSummary; title?: string }> = ({
  summary,
  title = 'Price Details',
}) => (
  <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 space-y-2.5 text-xs text-gray-700">
    <p className="font-extrabold text-gray-900 uppercase text-[11px] tracking-wider mb-2">
      {title} ({summary.itemCount} {summary.itemCount === 1 ? 'Item' : 'Items'})
    </p>
    <div className="flex justify-between">
      <span>Total MRP</span>
      <span className="font-semibold text-gray-900">{formatPrice(summary.totalMRP)}</span>
    </div>
    <div className="flex justify-between text-emerald-700 font-semibold">
      <span>Discount on MRP</span>
      <span>-{formatPrice(summary.discountOnMRP)}</span>
    </div>
    {summary.couponDiscount > 0 && (
      <div className="flex justify-between text-emerald-700 font-semibold">
        <span>Coupon Discount</span>
        <span>-{formatPrice(summary.couponDiscount)}</span>
      </div>
    )}
    <div className="flex justify-between">
      <span>Delivery Fee</span>
      <span>
        {summary.deliveryFee === 0 ? (
          <span className="text-emerald-700 font-extrabold uppercase text-[10px]">FREE</span>
        ) : (
          formatPrice(summary.deliveryFee)
        )}
      </span>
    </div>
    <hr className="border-gray-200" />
    <div className="flex justify-between text-sm font-extrabold text-gray-900 pt-1">
      <span>Total Amount</span>
      <span className="text-rose-700">{formatPrice(summary.totalAmount)}</span>
    </div>
  </div>
);
