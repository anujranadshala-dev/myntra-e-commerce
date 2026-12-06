import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { BarChart3, LayoutDashboard, Package, ShoppingBag, Users, X } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Avatar } from '@/components/ui/Avatar';
import { useAppSelector } from '@/store/hooks';
import { AnalyticsDashboard } from './AnalyticsDashboard';
import { OverviewTab } from './OverviewTab';
import { ProductsTab } from './ProductsTab';
import { OrdersTab, type OrdersView } from './OrdersTab';
import { UsersTab } from './UsersTab';
import { Segmented } from './dashboardUi';

export type DashboardTab = 'overview' | 'analytics' | 'products' | 'orders' | 'users';
export interface NavigateOpts {
  q?: string;
  newProduct?: boolean;
  ordersView?: OrdersView;
}

const TABS: { id: DashboardTab; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" aria-hidden="true" /> },
  { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" aria-hidden="true" /> },
  { id: 'products', label: 'Products', icon: <Package className="w-4 h-4" aria-hidden="true" /> },
  { id: 'orders', label: 'Orders', icon: <ShoppingBag className="w-4 h-4" aria-hidden="true" /> },
];
const ADMIN_TABS = [
  ...TABS,
  { id: 'users' as const, label: 'Users', icon: <Users className="w-4 h-4" aria-hidden="true" /> },
];

/**
 * Seller / admin dashboard (route /admin, guarded by <RequireAuth sellerOnly>). Same layout as the
 * Profile page: header, section list on the left, content on the right.
 *
 *            Seller                              Admin
 * Overview   own sales, own stock, own orders    whole store
 * Analytics  own sales                           whole store, or their own sales
 * Products   own products only                   all products (or only theirs)
 * Orders     orders with their items, read-only  all orders: details, status changes, refunds
 * Users      (not shown)                         every account: shopper ⇄ seller, block / unblock
 *
 * The server enforces every one of these rules; the UI only mirrors them.
 */
export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const user = useAppSelector(s => s.auth.user)!;
  const isAdmin = user.role === 'admin';
  const [tab, setTab] = useState<DashboardTab>('overview');
  // Lets the overview open Products with a search filled in, or with the "Add product" form open.
  const [productsIntent, setProductsIntent] = useState<{ q?: string; newProduct?: boolean; key: number }>({
    key: 0,
  });
  const [analyticsScope, setAnalyticsScope] = useState<'store' | 'seller'>(isAdmin ? 'store' : 'seller');

  // Lets the overview open Orders straight on the refunds queue.
  const [ordersIntent, setOrdersIntent] = useState<{ view: OrdersView; key: number }>({
    view: 'all',
    key: 0,
  });

  const goTo = (next: DashboardTab, opts: NavigateOpts = {}) => {
    if (next === 'products')
      setProductsIntent(i => ({ q: opts.q, newProduct: opts.newProduct, key: i.key + 1 }));
    if (next === 'orders') setOrdersIntent(i => ({ view: opts.ordersView ?? 'all', key: i.key + 1 }));
    setTab(next);
  };

  const title = isAdmin ? 'Admin dashboard' : 'Seller dashboard';
  const firstName = user.name.split(' ')[0];

  return (
    <Modal
      onClose={() => navigate('/')}
      title={title}
      maxWidth="max-w-6xl"
      className="h-[92vh] flex flex-col"
    >
      <div className="p-4 sm:px-6 border-b border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Avatar name={user.name} src={user.avatarUrl} size={44} />
          <div>
            <p className="text-base font-extrabold text-gray-900 flex items-center gap-2">
              {title}
              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-extrabold uppercase tracking-wider">
                {isAdmin ? 'Admin' : 'Seller'}
              </span>
            </p>
            <p className="text-xs text-gray-600">
              {user.name} · {isAdmin ? 'Manage the whole store' : 'Manage your products and sales'}
            </p>
          </div>
        </div>
        <button
          onClick={() => navigate('/')}
          aria-label="Close dashboard"
          className="p-1 text-gray-500 hover:text-gray-800 rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex flex-col sm:flex-row flex-1 min-h-0">
        <nav
          aria-label="Dashboard sections"
          className="sm:w-48 shrink-0 border-b sm:border-b-0 sm:border-r border-gray-100 p-2 flex sm:flex-col gap-1 overflow-x-auto"
        >
          {(isAdmin ? ADMIN_TABS : TABS).map(t => (
            <button
              key={t.id}
              onClick={() => goTo(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-bold whitespace-nowrap cursor-pointer ${
                tab === t.id ? 'bg-rose-50 text-rose-700' : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-gray-50/50">
          {tab === 'overview' && <OverviewTab isAdmin={isAdmin} firstName={firstName} onNavigate={goTo} />}
          {tab === 'analytics' && (
            <div className="space-y-4">
              {isAdmin && (
                <Segmented
                  label="Analytics scope"
                  value={analyticsScope}
                  onChange={setAnalyticsScope}
                  options={[
                    { value: 'store', label: 'Whole store' },
                    { value: 'seller', label: 'My products' },
                  ]}
                />
              )}
              <AnalyticsDashboard key={analyticsScope} scope={analyticsScope} />
            </div>
          )}
          {tab === 'products' && (
            <ProductsTab
              key={productsIntent.key}
              isAdmin={isAdmin}
              userId={user.id}
              initialQuery={productsIntent.q}
              startWithNew={productsIntent.newProduct}
            />
          )}
          {tab === 'orders' && (
            <OrdersTab key={ordersIntent.key} isAdmin={isAdmin} initialView={ordersIntent.view} />
          )}
          {tab === 'users' && isAdmin && <UsersTab currentUserId={user.id} />}
        </div>
      </div>
    </Modal>
  );
};
