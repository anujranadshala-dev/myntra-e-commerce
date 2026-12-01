import React from 'react';
import { useNavigate } from 'react-router';
import { Package, X } from 'lucide-react';
import { OrderTrackingStepper } from './OrderTrackingStepper';
import { Modal } from '@/components/ui/Modal';
import { useAppSelector } from '@/store/hooks';

/** Route component for /orders. */
export const OrderHistoryView: React.FC = () => {
  const navigate = useNavigate();
  const orders = useAppSelector(state => state.order.orders);
  const close = () => navigate('/');

  return (
    <Modal onClose={close} title="My orders" maxWidth="max-w-4xl" className="max-h-[90vh] flex flex-col">
      <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white">
        <div className="flex items-center gap-2">
          <Package className="w-5 h-5 text-rose-600" aria-hidden="true" />
          <p className="text-base font-extrabold text-gray-900 uppercase tracking-tight">My Orders & Live Tracking</p>
        </div>
        <button onClick={close} aria-label="Close orders" className="p-1 text-gray-400 hover:text-gray-700 rounded-lg cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
        {orders.length === 0 ? (
          <div className="py-16 text-center space-y-4">
            <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto">
              <Package className="w-8 h-8" aria-hidden="true" />
            </div>
            <p className="text-sm font-extrabold text-gray-900 uppercase">No Orders Placed Yet</p>
            <p className="text-xs text-gray-500">When you place orders, they will show up here with live status tracking.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map(order => (
              <OrderTrackingStepper key={order.id} order={order} />
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
