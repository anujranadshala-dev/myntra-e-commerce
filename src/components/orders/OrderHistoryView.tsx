import React from 'react';
import { Order } from '../../types';
import { OrderTrackingStepper } from './OrderTrackingStepper';
import { Package, X } from 'lucide-react';

interface OrderHistoryViewProps {
  isOpen: boolean;
  onClose: () => void;
  orders?: Order[];
  highlightedOrder?: Order | null;
}


export const OrderHistoryView: React.FC<OrderHistoryViewProps> = ({
  isOpen,
  onClose,
  orders = [],
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto font-sans">
      <div className="bg-white rounded-2xl max-w-4xl w-full my-8 overflow-hidden shadow-2xl border border-gray-100 relative text-gray-900 max-h-[90vh] flex flex-col">
        
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-rose-600" />
            <h2 className="text-base font-extrabold text-gray-900 uppercase tracking-tight">
              My Orders & Live Tracking
            </h2>
          </div>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-700 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {orders.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto">
                <Package className="w-8 h-8" />
              </div>
              <h3 className="text-sm font-extrabold text-gray-900 uppercase">No Orders Placed Yet</h3>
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

      </div>
    </div>
  );
};
