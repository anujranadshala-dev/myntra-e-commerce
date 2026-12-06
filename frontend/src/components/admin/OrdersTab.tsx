import React, { useEffect, useState } from 'react';
import { Loader2, RotateCcw, Search, ShoppingBag } from 'lucide-react';
import type { Order, OrderStatus, SellerOrder } from '@/types';
import { NEXT_STATUSES, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '@/constants/orders';
import { useGetAdminOrdersQuery, useGetSellerOrdersQuery, useUpdateOrderStatusMutation } from '@/api/shopApi';
import { getApiError } from '@/api/baseApi';
import { formatPrice, formatShortDateTime } from '@/utils/format';
import { AdminOrderDetail } from './AdminOrderDetail';
import {
  EmptyState,
  Pager,
  SectionHeader,
  Segmented,
  StatusBadge,
  cardClass,
  inputClass,
} from './dashboardUi';

const STATUS_FILTERS = Object.keys(ORDER_STATUS_LABEL) as OrderStatus[];

export type OrdersView = 'all' | 'refunds';

/**
 * Admin: every order. Search by number, filter by status, open an order for the full picture, and work
 * through the refunds queue. Seller: orders that include their products (read-only).
 */
export const OrdersTab: React.FC<{ isAdmin: boolean; initialView?: OrdersView }> = ({
  isAdmin,
  initialView = 'all',
}) => {
  const [view, setView] = useState<OrdersView>(initialView);
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const refunds = isAdmin && view === 'refunds';
  const admin = useGetAdminOrdersQuery(
    refunds
      ? { page, paymentStatus: 'REFUND_PENDING', q: q || undefined }
      : { page, status: status || undefined, q: q || undefined },
    { skip: !isAdmin },
  );
  const seller = useGetSellerOrdersQuery({ page, status: status || undefined }, { skip: isAdmin });
  // Shared with the overview card, so the count is already cached.
  const refundsDue = useGetAdminOrdersQuery({ page: 1, paymentStatus: 'REFUND_PENDING' }, { skip: !isAdmin });
  const { data, isLoading, isFetching, isError, error } = isAdmin ? admin : seller;
  const dueCount = refundsDue.data?.meta.total;

  return (
    <section aria-label="Orders">
      <SectionHeader
        title={isAdmin ? (refunds ? 'Refunds due' : 'All orders') : 'My orders'}
        subtitle={
          isAdmin
            ? refunds
              ? 'Paid orders that were cancelled. Send each refund, then mark it refunded.'
              : 'Open an order for full details. Move it along: processing → shipped → delivered.'
            : 'Orders that include your products. Only your items are shown; Myntra updates the delivery status.'
        }
      >
        {isAdmin && (
          <Segmented
            label="Order view"
            value={view}
            onChange={v => {
              setView(v);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All orders' },
              { value: 'refunds', label: `Refunds due${dueCount ? ` (${dueCount})` : ''}` },
            ]}
          />
        )}
      </SectionHeader>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        {isAdmin && (
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by order number, e.g. MYN-SEED-00109"
              aria-label="Search orders"
              className={`${inputClass} pl-9`}
            />
          </div>
        )}
        {!refunds && (
          <>
            <label htmlFor="order-status-filter" className="sr-only">
              Filter by status
            </label>
            <select
              id="order-status-filter"
              value={status}
              onChange={e => {
                setStatus(e.target.value as OrderStatus | '');
                setPage(1);
              }}
              className={`${inputClass} w-auto cursor-pointer`}
            >
              <option value="">All statuses</option>
              {STATUS_FILTERS.map(s => (
                <option key={s} value={s}>
                  {ORDER_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      {isLoading ? (
        <p className="p-6 text-sm text-gray-600 flex items-center gap-2" role="status">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading orders…
        </p>
      ) : isError ? (
        <p role="alert" className="p-6 text-sm text-rose-700">
          {getApiError(error).message}
        </p>
      ) : !data || data.items.length === 0 ? (
        <div className={cardClass}>
          <EmptyState
            icon={<ShoppingBag className="w-5 h-5" aria-hidden="true" />}
            title={
              refunds
                ? 'No refunds due'
                : q
                  ? `No orders match "${q}"`
                  : status
                    ? `No orders are "${ORDER_STATUS_LABEL[status]}"`
                    : 'No orders yet'
            }
            text={isAdmin ? undefined : 'When a shopper buys one of your products, it shows up here.'}
          />
        </div>
      ) : (
        <ul className={`space-y-3 transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
          {isAdmin
            ? (data.items as Order[]).map(o => (
                <AdminOrderCard key={o.id} order={o} onOpen={() => setOpenId(o.id)} />
              ))
            : (data.items as SellerOrder[]).map(o => <SellerOrderCard key={o.id} order={o} />)}
        </ul>
      )}

      {data && (
        <Pager
          page={data.meta.page}
          totalPages={data.meta.totalPages}
          total={data.meta.total}
          noun="orders"
          onPage={setPage}
        />
      )}

      {openId && <AdminOrderDetail orderId={openId} onClose={() => setOpenId(null)} />}
    </section>
  );
};

// ---------------------------------------------------------------------------------------------

const Thumbs: React.FC<{ items: { image?: string; title: string }[] }> = ({ items }) => (
  <div className="flex -space-x-2 shrink-0">
    {items.slice(0, 3).map((i, n) => (
      <div key={n} className="w-9 h-11 rounded border-2 border-white bg-gray-100 overflow-hidden">
        {i.image && (
          <img
            src={i.image}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top"
          />
        )}
      </div>
    ))}
    {items.length > 3 && (
      <div className="w-9 h-11 rounded border-2 border-white bg-gray-100 text-[10px] font-bold text-gray-600 flex items-center justify-center">
        +{items.length - 3}
      </div>
    )}
  </div>
);

const OrderMeta: React.FC<{ orderNumber: string; createdAt: string; status: OrderStatus }> = ({
  orderNumber,
  createdAt,
  status,
}) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
    <span className="font-extrabold text-gray-900 text-sm">{orderNumber}</span>
    <StatusBadge status={status} />
    <span className="text-xs text-gray-500">{formatShortDateTime(createdAt)}</span>
  </div>
);

const AdminOrderCard: React.FC<{ order: Order; onOpen: () => void }> = ({ order, onOpen }) => {
  const [updateStatus, { isLoading }] = useUpdateOrderStatusMutation();
  const [error, setError] = useState<string | null>(null);
  const next = NEXT_STATUSES[order.status];
  const units = order.items.reduce((n, i) => n + i.quantity, 0);

  const change = async (status: OrderStatus) => {
    setError(null);
    try {
      await updateStatus({ orderId: order.id, status, note: 'Updated from the admin dashboard' }).unwrap();
    } catch (err) {
      setError(getApiError(err).message);
    }
  };

  return (
    <li className={`${cardClass} p-4`}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <Thumbs items={order.items} />
        <div className="flex-1 min-w-0 space-y-1">
          <OrderMeta orderNumber={order.orderNumber} createdAt={order.createdAt} status={order.status} />
          {order.payment.status === 'REFUND_PENDING' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-800">
              <RotateCcw className="w-3 h-3" aria-hidden="true" /> Refund due
            </span>
          )}
          <p className="text-xs text-gray-600 truncate">
            {units} {units === 1 ? 'item' : 'items'} · {order.shippingAddress.name},{' '}
            {order.shippingAddress.city} {order.shippingAddress.pincode} ·{' '}
            {order.payment.method === 'COD' ? 'Cash on delivery' : 'Online'} (
            {PAYMENT_STATUS_LABEL[order.payment.status]})
          </p>
        </div>
        <div className="flex items-center gap-3 sm:flex-col sm:items-end">
          <div className="flex items-center gap-3">
            <span className="font-extrabold text-gray-900 tabular-nums">
              {formatPrice(order.pricing.totalAmount)}
            </span>
            <button
              type="button"
              onClick={onOpen}
              aria-label={`View details of order ${order.orderNumber}`}
              className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
            >
              Details
            </button>
          </div>
          {next.length > 0 ? (
            <div className="flex items-center gap-1.5">
              {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-500" aria-hidden="true" />}
              <select
                value=""
                disabled={isLoading}
                aria-label={`Update status of order ${order.orderNumber}`}
                onChange={e => e.target.value && change(e.target.value as OrderStatus)}
                className="text-xs font-bold border border-gray-300 rounded-lg px-2 py-1.5 bg-white cursor-pointer focus:outline-none focus:border-rose-500"
              >
                <option value="">Move to…</option>
                {/* Only the transitions the server's state machine allows. */}
                {next.map(s => (
                  <option key={s} value={s}>
                    {ORDER_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <span className="text-[11px] text-gray-500">No further steps</span>
          )}
        </div>
      </div>
      {error && (
        <p
          role="alert"
          className="mt-3 text-xs font-bold text-rose-700 bg-rose-50 p-2 rounded-lg border border-rose-200"
        >
          {error}
        </p>
      )}
    </li>
  );
};

const SellerOrderCard: React.FC<{ order: SellerOrder }> = ({ order }) => (
  <li className={`${cardClass} p-4`}>
    <div className="flex flex-col sm:flex-row sm:items-start gap-3">
      <Thumbs items={order.items} />
      <div className="flex-1 min-w-0 space-y-1.5">
        <OrderMeta orderNumber={order.orderNumber} createdAt={order.createdAt} status={order.status} />
        <ul className="text-xs text-gray-700 space-y-0.5">
          {order.items.map((i, n) => (
            <li key={n} className="truncate">
              <span className="font-bold">{i.brand}</span> {i.title} · Size {i.size} · Qty {i.quantity}
            </li>
          ))}
        </ul>
        <p className="text-[11px] text-gray-500">
          Ship to {order.shipTo.name}, {order.shipTo.city}, {order.shipTo.state} {order.shipTo.pincode} ·{' '}
          {order.payment.method === 'COD' ? 'Cash on delivery' : 'Online'} (
          {PAYMENT_STATUS_LABEL[order.payment.status]})
        </p>
      </div>
      <div className="sm:text-right">
        <p className="text-[11px] text-gray-500">Your sale</p>
        <p className="font-extrabold text-gray-900 tabular-nums">{formatPrice(order.sellerTotal)}</p>
      </div>
    </div>
  </li>
);
