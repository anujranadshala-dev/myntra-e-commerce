import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Loader2,
  Package,
  Plus,
  RotateCcw,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { useGetAnalyticsOverviewQuery } from '@/api/analyticsApi';
import { useGetMyProductsQuery } from '@/api/productsApi';
import { useGetAdminOrdersQuery, useGetSellerOrdersQuery } from '@/api/shopApi';
import { formatPrice, formatShortDateTime } from '@/utils/format';
import type { DashboardTab, NavigateOpts } from './AdminDashboard';
import { StatusBadge, cardClass, primaryBtn, secondaryBtn } from './dashboardUi';

interface OverviewTabProps {
  isAdmin: boolean;
  firstName: string;
  onNavigate: (tab: DashboardTab, opts?: NavigateOpts) => void;
}

/**
 * The landing view: headline numbers for the last 30 days, what needs attention, and the latest orders.
 * Seller: their own products and sales only. Admin: the whole store.
 */
export const OverviewTab: React.FC<OverviewTabProps> = ({ isAdmin, firstName, onNavigate }) => {
  const analytics = useGetAnalyticsOverviewQuery({ scope: isAdmin ? 'store' : 'seller', days: 30 });
  const products = useGetMyProductsQuery({ page: 1, scope: isAdmin ? 'all' : undefined });

  // The same queries the Orders tab makes on page 1, so switching tabs is instant (shared cache).
  const adminRecent = useGetAdminOrdersQuery({ page: 1 }, { skip: !isAdmin });
  const sellerRecent = useGetSellerOrdersQuery({ page: 1 }, { skip: isAdmin });
  const adminNew = useGetAdminOrdersQuery({ page: 1, status: 'PLACED' }, { skip: !isAdmin });
  const sellerNew = useGetSellerOrdersQuery({ page: 1, status: 'PLACED' }, { skip: isAdmin });
  const recent = isAdmin ? adminRecent : sellerRecent;
  const newOrders = (isAdmin ? adminNew : sellerNew).data?.meta.total;
  const refundsDue = useGetAdminOrdersQuery({ page: 1, paymentStatus: 'REFUND_PENDING' }, { skip: !isAdmin })
    .data?.meta.total;

  const k = analytics.data?.kpis;
  const lowStock = analytics.data?.lowStock ?? [];

  return (
    <section aria-label="Overview" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-gray-900">Hi {firstName} 👋</h3>
          <p className="text-xs text-gray-600">
            {isAdmin
              ? "Here's how the whole store did in the last 30 days."
              : "Here's how your products did in the last 30 days."}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onNavigate('products', { newProduct: true })}
            className={primaryBtn}
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> Add product
          </button>
          <button type="button" onClick={() => onNavigate('analytics')} className={secondaryBtn}>
            <BarChart3 className="w-4 h-4" aria-hidden="true" /> Full analytics
          </button>
        </div>
      </div>

      {/* Headline numbers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat
          label={isAdmin ? 'Store sales' : 'Your sales'}
          hint="Last 30 days"
          value={k && formatPrice(k.gmv)}
        />
        <Stat label="Orders" hint="Last 30 days" value={k?.orders.toLocaleString('en-IN')} />
        <Stat label="Units sold" hint="Last 30 days" value={k?.unitsSold.toLocaleString('en-IN')} />
        <Stat
          label={isAdmin ? 'Products in store' : 'Your products'}
          hint="Active listings"
          value={products.data?.meta.total.toLocaleString('en-IN')}
          onClick={() => onNavigate('products')}
        />
      </div>

      {/* What needs attention */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${isAdmin ? 'lg:grid-cols-3' : ''}`}>
        <AttentionCard
          icon={<Truck className="w-5 h-5" aria-hidden="true" />}
          title={
            newOrders === undefined
              ? 'New orders'
              : `${newOrders.toLocaleString('en-IN')} new ${newOrders === 1 ? 'order' : 'orders'}`
          }
          text={isAdmin ? 'Placed and waiting to be processed.' : 'Placed and waiting to be packed.'}
          action="View orders"
          onClick={() => onNavigate('orders')}
        />
        <AttentionCard
          icon={<AlertTriangle className="w-5 h-5" aria-hidden="true" />}
          title={
            analytics.data
              ? // The server returns at most 10 (lowest stock first).
                `${lowStock.length >= 10 ? '10+' : lowStock.length} ${lowStock.length === 1 ? 'product' : 'products'} low on stock`
              : 'Low stock'
          }
          text="5 or fewer units left."
          action="View products"
          onClick={() => onNavigate('products')}
        />
        {isAdmin && (
          <AttentionCard
            icon={<RotateCcw className="w-5 h-5" aria-hidden="true" />}
            title={
              refundsDue === undefined
                ? 'Refunds due'
                : `${refundsDue.toLocaleString('en-IN')} ${refundsDue === 1 ? 'refund' : 'refunds'} due`
            }
            text="Paid orders that were cancelled."
            action="Review"
            onClick={() => onNavigate('orders', { ordersView: 'refunds' })}
          />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Recent orders */}
        <div className={`${cardClass} p-4 lg:col-span-3`}>
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-extrabold text-gray-900">Recent orders</h4>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
            >
              See all
            </button>
          </div>
          {recent.isLoading ? (
            <Loader2 className="w-5 h-5 animate-spin text-gray-500" aria-label="Loading orders" />
          ) : !recent.data?.items.length ? (
            <p className="text-xs text-gray-600 py-6 text-center">
              <ShoppingBag className="w-5 h-5 mx-auto mb-1 text-gray-400" aria-hidden="true" />
              No orders yet.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {recent.data.items.slice(0, 5).map(o => (
                <li key={o.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-gray-900 truncate">{o.orderNumber}</p>
                    <p className="text-gray-500">{formatShortDateTime(o.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <StatusBadge status={o.status} />
                    <span className="font-bold tabular-nums w-20 text-right">
                      {formatPrice('sellerTotal' in o ? o.sellerTotal : o.pricing.totalAmount)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Low stock */}
        <div className={`${cardClass} p-4 lg:col-span-2`}>
          <h4 className="text-sm font-extrabold text-gray-900 mb-3">Low stock</h4>
          {analytics.isLoading ? (
            <Loader2 className="w-5 h-5 animate-spin text-gray-500" aria-label="Loading stock" />
          ) : lowStock.length === 0 ? (
            <p className="text-xs text-gray-600 py-6 text-center">
              <Package className="w-5 h-5 mx-auto mb-1 text-gray-400" aria-hidden="true" />
              Everything is well stocked.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {lowStock.slice(0, 5).map(p => (
                <li key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase text-gray-500">{p.brand}</p>
                    <p className="truncate text-gray-900">{p.title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('products', { q: p.title })}
                    aria-label={`Restock ${p.title}`}
                    className={`shrink-0 px-2 py-1 rounded font-bold cursor-pointer ${
                      p.stock === 0 ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {p.stock === 0 ? 'Out of stock' : `${p.stock} left`} · Restock
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};

const Stat: React.FC<{ label: string; hint: string; value?: string; onClick?: () => void }> = ({
  label,
  hint,
  value,
  onClick,
}) => {
  const body = (
    <>
      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-600">{label}</p>
      <p className="text-xl font-extrabold text-gray-900 tabular-nums mt-1">
        {value ?? <span className="inline-block w-16 h-6 rounded bg-gray-100 animate-pulse align-middle" />}
      </p>
      <p className="text-[11px] text-gray-500">{hint}</p>
    </>
  );
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={`${cardClass} p-4 text-left hover:border-rose-300 cursor-pointer`}
    >
      {body}
    </button>
  ) : (
    <div className={`${cardClass} p-4`}>{body}</div>
  );
};

const AttentionCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  text: string;
  action: string;
  onClick: () => void;
}> = ({ icon, title, text, action, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`${cardClass} p-4 flex items-start gap-3 text-left hover:border-rose-300 cursor-pointer group`}
  >
    <span className="w-10 h-10 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
      {icon}
    </span>
    <span className="flex-1 min-w-0">
      <span className="block text-sm font-extrabold text-gray-900">{title}</span>
      <span className="block text-xs text-gray-600">{text}</span>
      <span className="mt-1.5 text-xs font-bold text-rose-700 inline-flex items-center gap-1">
        {action}
        <ArrowRight
          className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform"
          aria-hidden="true"
        />
      </span>
    </span>
  </button>
);
