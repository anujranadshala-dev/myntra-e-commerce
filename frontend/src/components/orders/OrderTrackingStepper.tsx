import React from 'react';
import { Link } from 'react-router';
import {
  Check,
  Clock,
  Package,
  Truck,
  Home,
  Calendar,
  XCircle,
  CreditCard,
  type LucideIcon,
} from 'lucide-react';
import type { Order, OrderStatus } from '@/types';
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '@/constants/orders';
import { formatDate, formatPrice } from '@/utils/format';

const STAGES: { status: OrderStatus; icon: LucideIcon }[] = [
  { status: 'PLACED', icon: Clock },
  { status: 'PROCESSING', icon: Package },
  { status: 'SHIPPED', icon: Truck },
  { status: 'OUT_FOR_DELIVERY', icon: Truck },
  { status: 'DELIVERED', icon: Home },
];

interface OrderTrackingStepperProps {
  order: Order;
  /** Rendered in the header (cancel / complete payment buttons). */
  actions?: React.ReactNode;
}

export const OrderTrackingStepper: React.FC<OrderTrackingStepperProps> = ({ order, actions }) => {
  const currentStageIndex = STAGES.findIndex(s => s.status === order.status);
  const isCancelled = order.status === 'CANCELLED';
  const isAwaitingPayment = order.status === 'PENDING_PAYMENT';

  return (
    <article
      className="bg-white border border-[#eaeaec] p-6 space-y-6 font-sans shadow-xs"
      aria-label={`Order ${order.orderNumber}`}
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-[#eaeaec] pb-4 gap-3">
        <div>
          <span className="text-[10px] font-black text-[#ff3f6c] uppercase tracking-widest block">Order</span>
          <h3 className="text-sm font-black text-[#282c3f]">{order.orderNumber}</h3>
          <p className="text-[11px] text-[#9496a2]">Placed on {formatDate(order.createdAt)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isCancelled && !isAwaitingPayment && (
            <span className="flex items-center gap-2 bg-[#f5f5f6] text-[#282c3f] px-3 py-1.5 border border-[#eaeaec] text-xs font-bold">
              <Calendar className="w-3.5 h-3.5 text-[#ff3f6c]" aria-hidden="true" />
              Estimated delivery: {formatDate(order.estimatedDeliveryDate)}
            </span>
          )}
          {actions}
        </div>
      </div>

      {isCancelled ? (
        <p className="flex items-center gap-2 text-sm font-extrabold text-rose-700 bg-rose-50 border border-rose-100 p-3">
          <XCircle className="w-5 h-5" aria-hidden="true" /> This order was cancelled
          {order.payment.status === 'REFUND_PENDING' && (
            <span className="font-semibold">: your refund has been initiated.</span>
          )}
        </p>
      ) : isAwaitingPayment ? (
        <p className="flex items-center gap-2 text-sm font-extrabold text-amber-800 bg-amber-50 border border-amber-200 p-3">
          <CreditCard className="w-5 h-5" aria-hidden="true" /> Awaiting payment
          {order.paymentExpiresAt && (
            <span className="font-semibold">
              : items reserved until{' '}
              {new Date(order.paymentExpiresAt).toLocaleTimeString('en-IN', { timeStyle: 'short' })}
            </span>
          )}
        </p>
      ) : (
        <div className="relative py-4">
          <div className="absolute top-1/2 left-4 right-4 h-1 bg-[#eaeaec] -translate-y-1/2 z-0" />
          <div
            className="absolute top-1/2 left-4 h-1 bg-[#ff3f6c] -translate-y-1/2 z-0 transition-all duration-500"
            style={{ width: `${Math.max(0, (currentStageIndex / (STAGES.length - 1)) * 95)}%` }}
          />
          <ol className="relative z-10 flex justify-between items-center">
            {STAGES.map((stage, idx) => {
              const isCompleted = idx <= currentStageIndex;
              const isCurrent = idx === currentStageIndex;
              const Icon = stage.icon;
              return (
                <li
                  key={stage.status}
                  className="flex flex-col items-center"
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  <div
                    className={`w-10 h-10 flex items-center justify-center transition-all ${
                      isCompleted
                        ? 'bg-[#ff3f6c] text-white shadow-xs'
                        : 'bg-white border-2 border-[#eaeaec] text-[#9496a2]'
                    } ${isCurrent ? 'ring-4 ring-rose-100 scale-110' : ''}`}
                  >
                    {isCompleted ? (
                      <Check className="w-5 h-5 stroke-[3]" aria-hidden="true" />
                    ) : (
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-black uppercase mt-2 text-center max-w-[70px] ${isCompleted ? 'text-[#282c3f]' : 'text-[#9496a2]'}`}
                  >
                    {ORDER_STATUS_LABEL[stage.status]}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <div className="bg-[#f5f5f6] p-4 border border-[#eaeaec] space-y-3">
        <h4 className="text-xs font-black uppercase tracking-wider text-[#282c3f]">Tracking Updates</h4>
        <ol className="space-y-2 divide-y divide-[#eaeaec]">
          {[...order.statusHistory].reverse().map((hist, idx) => (
            <li key={idx} className="pt-2 text-xs flex justify-between items-start gap-4">
              <div>
                <span className="font-extrabold text-[#ff3f6c] uppercase text-[11px]">
                  {ORDER_STATUS_LABEL[hist.status]}
                </span>
                {hist.note && <p className="text-[#696b79] font-medium">{hist.note}</p>}
              </div>
              <time dateTime={hist.at} className="text-[10px] font-semibold text-[#9496a2] shrink-0">
                {new Date(hist.at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
              </time>
            </li>
          ))}
        </ol>
      </div>

      <div className="space-y-3">
        <h4 className="text-xs font-black uppercase tracking-wider text-[#282c3f]">
          Items ({order.items.length})
        </h4>
        <ul className="divide-y divide-[#eaeaec]">
          {order.items.map((item, idx) => (
            <li key={idx} className="py-2.5 flex items-center gap-3 text-xs">
              <img
                src={item.image}
                alt={item.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-12 h-14 object-cover object-top bg-[#f5f5f6] shrink-0 border border-[#eaeaec]"
              />
              <div className="flex-1 min-w-0">
                <p className="font-black uppercase text-[#282c3f] text-[11px]">{item.brand}</p>
                {item.slug ? (
                  <Link
                    to={`/product/${item.slug}`}
                    className="text-[#696b79] font-medium truncate block hover:text-[#ff3f6c]"
                  >
                    {item.title}
                  </Link>
                ) : (
                  <p className="text-[#696b79] font-medium truncate">{item.title}</p>
                )}
                <div className="flex gap-2 text-[#9496a2] text-[10px] font-bold mt-0.5">
                  <span>Size: {item.size}</span>
                  <span>Qty: {item.quantity}</span>
                </div>
              </div>
              <span className="font-black text-[#282c3f]">{formatPrice(item.price * item.quantity)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-[#f5f5f6] p-4 border border-[#eaeaec]">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-[#9496a2] block mb-1">
            Shipping Address
          </span>
          <p className="font-extrabold text-[#282c3f]">{order.shippingAddress.name}</p>
          <p className="text-[#696b79]">
            {order.shippingAddress.address}
            {order.shippingAddress.locality ? `, ${order.shippingAddress.locality}` : ''}
          </p>
          <p className="text-[#696b79]">
            {order.shippingAddress.city}, {order.shippingAddress.state} - {order.shippingAddress.pincode}
          </p>
          <p className="text-[#282c3f] font-extrabold mt-1">Phone: {order.shippingAddress.mobile}</p>
        </div>
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-[#9496a2] block mb-1">
            Payment
          </span>
          <p className="font-extrabold text-[#282c3f]">
            {order.payment.method === 'COD' ? 'Cash on Delivery' : 'Online (Razorpay)'}
          </p>
          <p className="font-extrabold text-emerald-700">
            Status: {PAYMENT_STATUS_LABEL[order.payment.status]}
          </p>
          {order.payment.paymentId && (
            <p className="text-[#9496a2] text-[10px] break-all">Payment ID: {order.payment.paymentId}</p>
          )}
          {order.pricing.couponCode && (
            <p className="text-[#696b79] text-[11px]">
              Coupon {order.pricing.couponCode}: -{formatPrice(order.pricing.couponDiscount)}
            </p>
          )}
          <p className="text-[#ff3f6c] font-black text-sm mt-2">
            {order.payment.status === 'PAID' ? 'Total paid' : 'Amount payable'}:{' '}
            {formatPrice(order.pricing.totalAmount)}
          </p>
        </div>
      </div>
    </article>
  );
};
