import { Category, SortOption } from '@/types';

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

/** UI limit for the quantity picker. The server enforces the real limit (and stock). */
export const MAX_QTY_PER_ITEM = 5;
