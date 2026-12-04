/* eslint-disable react-refresh/only-export-components -- route config module, not a hot-reloaded component file */
import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router';
import { Loader2 } from 'lucide-react';
import { RootLayout } from '@/layouts/RootLayout';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PrivacyPage } from '@/pages/PrivacyPage';
import { RequireAuth } from './RequireAuth';
import { ProductDetailModal } from '@/components/product/ProductDetailModal';
import { WishlistModal } from '@/components/wishlist/WishlistModal';
import { OrderHistoryView } from '@/components/orders/OrderHistoryView';
import { CheckoutModal } from '@/components/checkout/CheckoutModal';

/**
 * Code-split: the admin dashboard (and its charting library) is only downloaded when a seller/admin opens /admin.
 * Shoppers never pay for it.
 */
const AdminDashboard = lazy(() =>
  import('@/components/admin/AdminDashboard').then(m => ({ default: m.AdminDashboard })),
);

const ProfilePage = lazy(() =>
  import('@/components/profile/ProfilePage').then(m => ({ default: m.ProfilePage })),
);

const RouteFallback = () => (
  <div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
    <Loader2 className="w-8 h-8 animate-spin text-white" aria-label="Loading" />
  </div>
);

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      {
        path: '/',
        element: <HomePage />,
        children: [
          { path: 'product/:productId', element: <ProductDetailModal /> },
          {
            path: 'wishlist',
            element: (
              <RequireAuth>
                <WishlistModal />
              </RequireAuth>
            ),
          },
          {
            path: 'profile',
            element: (
              <RequireAuth>
                <Suspense fallback={<RouteFallback />}>
                  <ProfilePage />
                </Suspense>
              </RequireAuth>
            ),
          },
          {
            path: 'orders',
            element: (
              <RequireAuth>
                <OrderHistoryView />
              </RequireAuth>
            ),
          },
          {
            path: 'checkout',
            element: (
              <RequireAuth>
                <CheckoutModal />
              </RequireAuth>
            ),
          },
          {
            path: 'admin',
            element: (
              <RequireAuth sellerOnly>
                <Suspense fallback={<RouteFallback />}>
                  <AdminDashboard />
                </Suspense>
              </RequireAuth>
            ),
          },
        ],
      },
      { path: 'privacy', element: <PrivacyPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
