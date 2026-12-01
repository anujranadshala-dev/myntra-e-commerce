import { createBrowserRouter } from 'react-router';
import { RootLayout } from '@/layouts/RootLayout';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { RequireAuth } from './RequireAuth';
import { ProductDetailModal } from '@/components/product/ProductDetailModal';
import { WishlistModal } from '@/components/wishlist/WishlistModal';
import { OrderHistoryView } from '@/components/orders/OrderHistoryView';
import { CheckoutModal } from '@/components/checkout/CheckoutModal';
import { AdminDashboard } from '@/components/admin/AdminDashboard';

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
                <AdminDashboard />
              </RequireAuth>
            ),
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
