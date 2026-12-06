import React, { useState } from 'react';
import { Link } from 'react-router';
import { Check, Loader2, RotateCcw, X } from 'lucide-react';
import type { OrderStatus } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { useGetAdminOrderQuery, useMarkRefundedMutation } from '@/api/adminApi';
import { useUpdateOrderStatusMutation } from '@/api/shopApi';
import { getApiError } from '@/api/baseApi';
import { NEXT_STATUSES, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '@/constants/orders';
import { formatPrice, formatShortDateTime } from '@/utils/format';
import { StatusBadge, cardClass, inputClass, primaryBtn } from './dashboardUi';

/** Everything about one order, for admins: buyer, items, money, payment, timeline, and the actions. */
export const AdminOrderDetail: React.FC<{ orderId: string; onClose: () => void }> = ({
  orderId,
  onClose,
}) => {
  const { data: order, isLoading, isError, error } = useGetAdminOrderQuery(orderId);

  return (
    <Modal
      onClose={onClose}
      title="Order details"
      maxWidth="max-w-3xl"
      className="max-h-[90vh] flex flex-col"
    >
      <div className="p-4 sm:px-6 border-b border-gray-100 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-gray-900 flex flex-wrap items-center gap-2">
            {order?.orderNumber ?? 'Order'}
            {order && <StatusBadge status={order.status} />}
          </h3>
          {order && <p className="text-xs text-gray-600">Placed {formatShortDateTime(order.createdAt)}</p>}
        </div>
        <button
          onClick={onClose}
          aria-label="Close order details"
          className="p-1 text-gray-500 hover:text-gray-800 rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-gray-50/50">
        {isLoading ? (
          <p className="text-sm text-gray-600 flex items-center gap-2" role="status">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading order…
          </p>
        ) : isError || !order ? (
          <p role="alert" className="text-sm text-rose-700">
            {getApiError(error).message}
          </p>
        ) : (
          <div className="space-y-4">
            {order.payment.status === 'REFUND_PENDING' && (
              <RefundPanel orderId={order.id} amount={order.pricing.totalAmount} />
            )}
            {NEXT_STATUSES[order.status].length > 0 && (
              <StatusPanel orderId={order.id} current={order.status} />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className={`${cardClass} p-4 text-sm`}>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 mb-2">Buyer</h4>
                {order.buyer ? (
                  <>
                    <p className="font-bold text-gray-900">
                      {order.buyer.name}
                      {order.buyer.isBlocked && (
                        <span className="ml-2 px-1.5 py-px rounded bg-gray-100 text-gray-700 text-[10px] font-bold">
                          Blocked
                        </span>
                      )}
                    </p>
                    <p className="text-gray-700 break-all">{order.buyer.email}</p>
                    {order.buyer.mobile && <p className="text-gray-700">+91 {order.buyer.mobile}</p>}
                  </>
                ) : (
                  <p className="text-gray-600">Account deleted</p>
                )}
              </div>
              <div className={`${cardClass} p-4 text-sm`}>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 mb-2">
                  Ship to
                </h4>
                <p className="font-bold text-gray-900">{order.shippingAddress.name}</p>
                <p className="text-gray-700">
                  {order.shippingAddress.address}
                  {order.shippingAddress.locality && `, ${order.shippingAddress.locality}`}
                </p>
                <p className="text-gray-700">
                  {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.pincode}
                </p>
                <p className="text-gray-700">+91 {order.shippingAddress.mobile}</p>
              </div>
            </div>

            <div className={`${cardClass} p-4`}>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 mb-2">Items</h4>
              <ul className="divide-y divide-gray-100">
                {order.items.map((i, n) => (
                  <li key={n} className="py-2.5 flex items-center gap-3 text-sm">
                    <div className="w-10 h-12 rounded bg-gray-100 overflow-hidden shrink-0">
                      {i.image && (
                        <img
                          src={i.image}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-extrabold uppercase text-gray-500">{i.brand}</p>
                      {i.slug ? (
                        <Link
                          to={`/product/${i.slug}`}
                          className="block truncate text-gray-900 hover:text-rose-700"
                        >
                          {i.title}
                        </Link>
                      ) : (
                        <p className="truncate text-gray-900">{i.title}</p>
                      )}
                      <p className="text-xs text-gray-600">
                        Size {i.size} · Qty {i.quantity} × {formatPrice(i.price)}
                      </p>
                    </div>
                    <span className="font-bold tabular-nums">{formatPrice(i.price * i.quantity)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 pt-3 border-t border-gray-100 text-sm space-y-1">
                <Row label="Total MRP" value={formatPrice(order.pricing.totalMRP)} />
                <Row label="Discount on MRP" value={`− ${formatPrice(order.pricing.discountOnMRP)}`} />
                {order.pricing.couponDiscount > 0 && (
                  <Row
                    label={`Coupon ${order.pricing.couponCode ?? ''}`}
                    value={`− ${formatPrice(order.pricing.couponDiscount)}`}
                  />
                )}
                <Row
                  label="Delivery"
                  value={order.pricing.deliveryFee ? formatPrice(order.pricing.deliveryFee) : 'Free'}
                />
                <Row label="Total paid" value={formatPrice(order.pricing.totalAmount)} strong />
              </dl>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className={`${cardClass} p-4 text-sm`}>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 mb-2">
                  Payment
                </h4>
                <dl className="space-y-1">
                  <Row
                    label="Method"
                    value={order.payment.method === 'COD' ? 'Cash on delivery' : 'Online'}
                  />
                  <Row label="Status" value={PAYMENT_STATUS_LABEL[order.payment.status]} strong />
                  {order.payment.paymentId && <Row label="Payment id" value={order.payment.paymentId} mono />}
                  {order.payment.paidAt && (
                    <Row label="Paid" value={formatShortDateTime(order.payment.paidAt)} />
                  )}
                  {order.payment.refundedAt && (
                    <Row label="Refunded" value={formatShortDateTime(order.payment.refundedAt)} />
                  )}
                  {order.payment.refundReference && (
                    <Row label="Refund ref." value={order.payment.refundReference} mono />
                  )}
                </dl>
              </div>
              <div className={`${cardClass} p-4 text-sm`}>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-600 mb-2">
                  Timeline
                </h4>
                <ol className="space-y-2">
                  {[...order.statusHistory].reverse().map((h, n) => (
                    <li key={n} className="flex gap-2">
                      <span className="mt-1.5 w-2 h-2 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="font-bold text-gray-900">{ORDER_STATUS_LABEL[h.status]}</p>
                        <p className="text-xs text-gray-600">
                          {formatShortDateTime(h.at)}
                          {h.note && ` · ${h.note}`}
                        </p>
                      </div>
                    </li>
                  ))}
                  {order.statusHistory.length === 0 && (
                    <p className="text-xs text-gray-600">No history recorded.</p>
                  )}
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

const Row: React.FC<{ label: string; value: string; strong?: boolean; mono?: boolean }> = ({
  label,
  value,
  strong,
  mono,
}) => (
  <div className="flex justify-between gap-3">
    <dt className="text-gray-600">{label}</dt>
    <dd
      className={`text-right break-all ${strong ? 'font-extrabold text-gray-900' : 'text-gray-800'} ${mono ? 'font-mono text-xs' : ''}`}
    >
      {value}
    </dd>
  </div>
);

const StatusPanel: React.FC<{ orderId: string; current: OrderStatus }> = ({ orderId, current }) => {
  const [update, { isLoading }] = useUpdateOrderStatusMutation();
  const [error, setError] = useState<string | null>(null);

  const move = async (status: OrderStatus) => {
    if (
      status === 'CANCELLED' &&
      !confirm('Cancel this order? Stock goes back, and a paid order is queued for refund.')
    )
      return;
    setError(null);
    try {
      await update({ orderId, status, note: 'Updated from the admin dashboard' }).unwrap();
    } catch (err) {
      setError(getApiError(err).message);
    }
  };

  return (
    <div className={`${cardClass} p-4`}>
      <p className="text-xs font-extrabold uppercase tracking-wider text-gray-600 mb-2">Next step</p>
      <div className="flex flex-wrap gap-2">
        {NEXT_STATUSES[current].map(s => (
          <button
            key={s}
            type="button"
            disabled={isLoading}
            onClick={() => move(s)}
            className={
              s === 'CANCELLED'
                ? 'px-4 py-2 border border-gray-300 text-gray-800 text-xs font-extrabold uppercase tracking-wider rounded-lg hover:border-rose-400 hover:text-rose-700 cursor-pointer disabled:opacity-50'
                : primaryBtn
            }
          >
            {s === 'CANCELLED' ? 'Cancel order' : `Mark as ${ORDER_STATUS_LABEL[s].toLowerCase()}`}
          </button>
        ))}
        {isLoading && (
          <Loader2 className="w-4 h-4 animate-spin text-gray-500 self-center" aria-hidden="true" />
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs font-bold text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
};

const RefundPanel: React.FC<{ orderId: string; amount: number }> = ({ orderId, amount }) => {
  const [reference, setReference] = useState('');
  const [markRefunded, { isLoading }] = useMarkRefundedMutation();
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await markRefunded({ id: orderId, reference: reference.trim() || undefined }).unwrap();
    } catch (err) {
      setError(getApiError(err).message);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <p className="text-sm font-extrabold text-amber-900 flex items-center gap-1.5">
        <RotateCcw className="w-4 h-4" aria-hidden="true" /> Refund due: {formatPrice(amount)}
      </p>
      <p className="text-xs text-amber-900/80 mt-0.5">
        This paid order was cancelled. Send the refund from the payment gateway, then record it here. (Demo
        payments are simulated, so no real money moves.)
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label htmlFor="refund-ref" className="sr-only">
          Refund reference (optional)
        </label>
        <input
          id="refund-ref"
          value={reference}
          onChange={e => setReference(e.target.value)}
          maxLength={100}
          placeholder="Refund reference (optional), e.g. rfnd_…"
          className={`${inputClass} flex-1 min-w-[200px]`}
        />
        <button type="submit" disabled={isLoading} className={primaryBtn}>
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="w-4 h-4" aria-hidden="true" />
          )}
          Mark refunded
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs font-bold text-rose-700">
          {error}
        </p>
      )}
    </form>
  );
};
