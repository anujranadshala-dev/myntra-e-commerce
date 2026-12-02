import React from 'react';
import { Flame } from 'lucide-react';
import { useGetTrendingProductsQuery } from '@/api/analyticsApi';
import { ProductCard } from '@/components/product/ProductCard';

/** Best sellers of the last 7 days (orders aggregation, cached for 5 minutes). Hidden if there's nothing to show. */
export const TrendingStrip: React.FC = () => {
  const { data = [] } = useGetTrendingProductsQuery({ days: 7, limit: 8 });
  if (data.length < 4) return null;

  return (
    <section aria-labelledby="trending-heading" className="mb-8">
      <div className="flex items-center gap-2 mb-3">
        <Flame className="w-4 h-4 text-[#ff3f6c]" aria-hidden="true" />
        <h2 id="trending-heading" className="text-sm font-extrabold uppercase tracking-wider text-gray-900">
          Trending this week
        </h2>
      </div>
      <ul className="flex gap-4 overflow-x-auto pb-2 snap-x">
        {data.map(product => (
          <li key={product.id} className="w-44 shrink-0 snap-start">
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
};
