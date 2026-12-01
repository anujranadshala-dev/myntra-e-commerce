import { Category, Coupon, SortOption } from '@/types';

export const CATEGORIES: Category[] = ['Men', 'Women', 'Kids', 'Home & Living', 'Beauty', 'Footwear'];

export const PRICE_SLIDER = { min: 300, max: 10000, step: 100 } as const;

export const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'popularity', label: 'Popularity' },
  { value: 'newest', label: 'New Arrivals' },
  { value: 'price-low-high', label: 'Price: Low to High' },
  { value: 'price-high-low', label: 'Price: High to Low' },
  { value: 'discount', label: 'Better Discount' },
  { value: 'rating', label: 'Customer Rating' },
];

/** Pricing rules. These will move to the backend in Phase 3 (the server must own pricing). */
export const FREE_DELIVERY_THRESHOLD = 999;
export const DELIVERY_FEE = 99;
export const MAX_QTY_PER_ITEM = 5;

export const COUPONS: Coupon[] = [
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
