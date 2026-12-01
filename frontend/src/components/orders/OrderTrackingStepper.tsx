import React from 'react';
import { Order, OrderStatus } from '@/types';
import { formatDate, formatPrice } from '@/utils/format';
import { Check, Clock, Package, Truck, Home, Calendar, type LucideIcon } from 'lucide-react';

interface OrderTrackingStepperProps {
  order: Order;
}

const STAGES: { status: OrderStatus; label: string; icon: LucideIcon }[] = [
  { status: 'Placed', label: 'Order Placed', icon: Clock },
  { status: 'Processing', label: 'Processing', icon: Package },
  { status: 'Shipped', label: 'Shipped', icon: Truck },
  { status: 'Out for Delivery', label: 'Out for Delivery', icon: Truck },
  { status: 'Delivered', label: 'Delivered', icon: Home },
];

export const OrderTrackingStepper: React.FC<OrderTrackingStepperProps> = ({ order }) => {
  const currentStageIndex = STAGES.findIndex(s => s.status === order.orderStatus);

  return (
    <div className="bg-white border border-[#eaeaec] p-6 space-y-6 font-sans shadow-xs">
      
      {/* Order Info Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-[#eaeaec] pb-4 gap-2">
        <div>
          <span className="text-[10px] font-black text-[#ff3f6c] uppercase tracking-widest block">ORDER ID</span>
          <h3 className="text-sm font-black text-[#282c3f]">{order.id}</h3>
        </div>
        <div className="flex items-center gap-2 bg-[#f5f5f6] text-[#282c3f] px-3 py-1.5 border border-[#eaeaec] text-xs font-bold">
          <Calendar className="w-3.5 h-3.5 text-[#ff3f6c]" />
          <span>Estimated Delivery: {formatDate(order.estimatedDeliveryDate)}</span>
        </div>
      </div>

      {/* Stepper Bar */}
      <div className="relative py-4">
        {/* Connecting Line */}
        <div className="absolute top-1/2 left-4 right-4 h-1 bg-[#eaeaec] -translate-y-1/2 z-0" />
        <div
          className="absolute top-1/2 left-4 h-1 bg-[#ff3f6c] -translate-y-1/2 z-0 transition-all duration-500"
          style={{
            width: `${Math.max(0, (currentStageIndex / (STAGES.length - 1)) * 95)}%`,
          }}
        />

        {/* Steps */}
        <div className="relative z-10 flex justify-between items-center">
          {STAGES.map((stage, idx) => {
            const isCompleted = idx <= currentStageIndex;
            const isCurrent = idx === currentStageIndex;
            const Icon = stage.icon;

            return (
              <div key={stage.status} className="flex flex-col items-center group">
                <div
                  className={`w-10 h-10 flex items-center justify-center font-bold text-xs transition-all ${
                    isCompleted
                      ? 'bg-[#ff3f6c] text-white shadow-xs'
                      : 'bg-white border-2 border-[#eaeaec] text-[#9496a2]'
                  } ${isCurrent ? 'ring-4 ring-rose-100 scale-110' : ''}`}
                >
                  {isCompleted ? <Check className="w-5 h-5 stroke-[3]" /> : <Icon className="w-4 h-4" />}
                </div>
                <span className={`text-[10px] font-black uppercase mt-2 text-center max-w-[70px] ${
                  isCompleted ? 'text-[#282c3f]' : 'text-[#9496a2]'
                }`}>
                  {stage.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Status History Timeline */}
      <div className="bg-[#f5f5f6] p-4 border border-[#eaeaec] space-y-3">
        <h4 className="text-xs font-black uppercase tracking-wider text-[#282c3f]">Tracking Updates</h4>
        <div className="space-y-2 divide-y divide-[#eaeaec]">
          {order.statusHistory.map((hist, idx) => (
            <div key={idx} className="pt-2 text-xs flex justify-between items-start gap-4">
              <div>
                <span className="font-extrabold text-[#ff3f6c] uppercase text-[11px]">{hist.status}</span>
                <p className="text-[#696b79] font-medium">{hist.note || `Order marked as ${hist.status}`}</p>
              </div>
              <span className="text-[10px] font-semibold text-[#9496a2] shrink-0">
                {new Date(hist.timestamp).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Order Items Snapshot */}
      <div className="space-y-3">
        <h4 className="text-xs font-black uppercase tracking-wider text-[#282c3f]">Items in this Order ({order.items.length})</h4>
        <div className="divide-y divide-[#eaeaec]">
          {order.items.map((item, idx) => (
            <div key={idx} className="py-2.5 flex items-center gap-3 text-xs">
              <img src={item.image} alt={item.title} referrerPolicy="no-referrer" className="w-12 h-14 object-cover object-top bg-[#f5f5f6] shrink-0 border border-[#eaeaec]" />
              <div className="flex-1">
                <p className="font-black uppercase text-[#282c3f] text-[11px]">{item.brand}</p>
                <p className="text-[#696b79] font-medium truncate">{item.title}</p>
                <div className="flex gap-2 text-[#9496a2] text-[10px] font-bold mt-0.5">
                  <span>Size: {item.size}</span>
                  <span>Qty: {item.quantity}</span>
                </div>
              </div>
              <span className="font-black text-[#282c3f]">{formatPrice(item.price * item.quantity)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Shipping Address & Payment summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-[#f5f5f6] p-4 border border-[#eaeaec]">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-[#9496a2] block mb-1">Shipping Address</span>
          <p className="font-extrabold text-[#282c3f]">{order.shippingAddress.name}</p>
          <p className="text-[#696b79]">{order.shippingAddress.address}, {order.shippingAddress.locality}</p>
          <p className="text-[#696b79]">{order.shippingAddress.city}, {order.shippingAddress.state} - {order.shippingAddress.pincode}</p>
          <p className="text-[#282c3f] font-extrabold mt-1">Phone: {order.shippingAddress.mobile}</p>
        </div>
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-[#9496a2] block mb-1">Payment Method</span>
          <p className="font-extrabold text-[#282c3f]">{order.paymentDetails.method}</p>
          <p className="text-emerald-700 font-extrabold">Status: {order.paymentDetails.status}</p>
          <p className="text-[#9496a2] text-[10px]">Payment ID: {order.paymentDetails.paymentId}</p>
          <p className="text-[#ff3f6c] font-black text-sm mt-2">{order.paymentDetails.status === 'Success' ? 'Total Paid' : 'Amount Payable'}: {formatPrice(order.totalAmount)}</p>
        </div>
      </div>

    </div>
  );
};

