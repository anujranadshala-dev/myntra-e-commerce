import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Flame } from 'lucide-react';
import { useGetTrendingProductsQuery } from '@/api/analyticsApi';
import { ProductCard } from '@/components/product/ProductCard';

/**
 * Best sellers of the last 7 days (orders aggregation, cached for 5 minutes). Hidden if there's nothing to show.
 * Desktop navigation is via the arrow buttons (no visible scrollbar, mouse wheel scrolls the page as usual).
 * Touch and trackpad swipes still work, so phones can browse the strip.
 */
export const TrendingStrip: React.FC = () => {
  const { data = [] } = useGetTrendingProductsQuery({ days: 7, limit: 12 });
  const scroller = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const visible = data.length >= 4;

  const updateEdges = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 0, end: el.scrollLeft >= el.scrollWidth - el.clientWidth - 1 });
  }, []);

  useEffect(() => {
    updateEdges();
    window.addEventListener('resize', updateEdges);
    return () => window.removeEventListener('resize', updateEdges);
  }, [updateEdges, data.length]);

  /** Arrow buttons page by most of the visible width. */
  const page = (dir: -1 | 1) => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };

  if (!visible) return null;

  return (
    <section aria-labelledby="trending-heading" className="mb-8">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-[#d81b55]" aria-hidden="true" />
          <h2 id="trending-heading" className="text-sm font-extrabold uppercase tracking-wider text-gray-900">
            Trending this week
          </h2>
        </div>
        <div className="flex gap-2">
          {([-1, 1] as const).map(dir => (
            <button
              key={dir}
              onClick={() => page(dir)}
              disabled={dir === -1 ? edges.start : edges.end}
              aria-label={dir === -1 ? 'Scroll trending left' : 'Scroll trending right'}
              className="w-8 h-8 rounded-full border border-[#eaeaec] bg-white flex items-center justify-center text-[#282c3f] shadow-xs hover:border-[#282c3f] disabled:opacity-30 disabled:hover:border-[#eaeaec] cursor-pointer disabled:cursor-default transition-colors"
            >
              {dir === -1 ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        {/* Edge fades hint that there's more to scroll. */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute left-0 top-0 bottom-0 w-10 z-10 bg-gradient-to-r from-[#f9fafb] to-transparent transition-opacity ${edges.start ? 'opacity-0' : 'opacity-100'}`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute right-0 top-0 bottom-0 w-10 z-10 bg-gradient-to-l from-[#f9fafb] to-transparent transition-opacity ${edges.end ? 'opacity-0' : 'opacity-100'}`}
        />
        <ul
          ref={scroller}
          onScroll={updateEdges}
          aria-label="Trending products"
          className="no-scrollbar flex gap-4 overflow-x-auto snap-x"
        >
          {data.map(product => (
            <li key={product.id} className="w-44 shrink-0 snap-start">
              <ProductCard product={product} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
