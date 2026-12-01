import React from 'react';
import { Outlet, useNavigate } from 'react-router';
import { CheckCircle2, X } from 'lucide-react';
import { HeroBanner } from '@/components/home/HeroBanner';
import { ProductFilterSidebar } from '@/components/product/ProductFilterSidebar';
import { ProductGrid } from '@/components/product/ProductGrid';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setFilters } from '@/store/slices/filterSlice';
import { dismissOrderBanner } from '@/store/slices/orderSlice';
import { formatDate } from '@/utils/format';

/**
 * Catalogue page. Child routes (/product/:id, /wishlist, /orders, /checkout, /admin)
 * render into <Outlet/> as modals, so the catalogue stays mounted (scroll position is kept)
 * and every overlay has a real, shareable URL that works with the back button.
 */
export const HomePage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const lastOrder = useAppSelector(state =>
    state.order.lastPlacedOrderId ? state.order.orders.find(o => o.id === state.order.lastPlacedOrderId) : null,
  );

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {lastOrder && (
        <div
          role="status"
          className="mb-6 bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-4 rounded-xl shadow-lg flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-200 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-black text-sm uppercase">Order placed successfully! (ID: {lastOrder.id})</p>
              <p className="text-xs text-emerald-100">
                Estimated delivery: {formatDate(lastOrder.estimatedDeliveryDate)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/orders')}
              className="px-4 py-2 bg-white text-emerald-800 font-extrabold text-xs uppercase rounded-lg shadow hover:bg-emerald-50 cursor-pointer"
            >
              Track Order
            </button>
            <button
              onClick={() => dispatch(dismissOrderBanner())}
              aria-label="Dismiss"
              className="p-1 text-emerald-100 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <HeroBanner onSelectCategory={category => dispatch(setFilters({ category }))} />

      <div className="flex flex-col lg:flex-row gap-6">
        <ProductFilterSidebar />
        <ProductGrid />
      </div>

      <Outlet />
    </main>
  );
};
