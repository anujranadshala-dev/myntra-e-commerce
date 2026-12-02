import React from 'react';
import { Outlet } from 'react-router';
import { HeroBanner } from '@/components/home/HeroBanner';
import { TrendingStrip } from '@/components/home/TrendingStrip';
import { ProductFilterSidebar } from '@/components/product/ProductFilterSidebar';
import { ProductGrid } from '@/components/product/ProductGrid';
import { useAppDispatch } from '@/store/hooks';
import { setFilters } from '@/store/slices/filterSlice';

/**
 * Catalogue page. Child routes (/product/:id, /wishlist, /orders, /checkout, /admin)
 * render into <Outlet/> as modals, so the catalogue stays mounted (scroll position is kept)
 * and every overlay has a real, shareable URL that works with the back button.
 */
export const HomePage: React.FC = () => {
  const dispatch = useAppDispatch();

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <HeroBanner onSelectCategory={category => dispatch(setFilters({ category }))} />
      <TrendingStrip />

      <div className="flex flex-col lg:flex-row gap-6">
        <ProductFilterSidebar />
        <ProductGrid />
      </div>

      <Outlet />
    </main>
  );
};
