import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { CheckCircle2, ChevronLeft, ChevronRight, Loader2, Package, X } from 'lucide-react';
import { OrderTrackingStepper } from './OrderTrackingStepper';
import { MockGatewayDialog } from '@/components/checkout/MockGatewayDialog';
import { Modal } from '@/components/ui/Modal';
import { shopApi, useCancelOrderMutation, useGetMyOrdersQuery } from '@/api/shopApi';
import { getApiError } from '@/api/baseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { usePaymentFlow } from '@/hooks/usePaymentFlow';
import { CUSTOMER_CANCELLABLE } from '@/constants/orders';
import type { Order } from '@/types';

/** Route component for /orders. */
export const OrderHistoryView: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(state => state.auth.user);
  const placedOrderNumber = (location.state as { placedOrderNumber?: string } | null)?.placedOrderNumber;

  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching } = useGetMyOrdersQuery(page);
  const [cancelOrder] = useCancelOrderMutation();
  const { pay, mockSession } = usePaymentFlow();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const close = () => navigate('/');

  const handleCancel = async (order: Order) => {
    if (!confirm(`Cancel order ${order.orderNumber}?`)) return;
    setBusyId(order.id);
    try {
      await cancelOrder({ orderId: order.id }).unwrap();
      setMessage({ ok: true, text: `Order ${order.orderNumber} was cancelled.` });
    } catch (err) {
      setMessage({ ok: false, text: getApiError(err).message });
    } finally {
      setBusyId(null);
    }
  };

  const handleCompletePayment = async (order: Order) => {
    setBusyId(order.id);
    try {
      // Fetch fresh payment instructions. The order may have expired since the list was loaded.
      const { payment } = await dispatch(
        shopApi.endpoints.getOrder.initiate(order.id, { forceRefetch: true }),
      ).unwrap();
      if (!payment) {
        setMessage({ ok: false, text: 'This order is no longer awaiting payment.' });
        return;
      }
      const outcome = await pay(order, payment, user);
      if (outcome.status === 'paid')
        setMessage({ ok: true, text: `Payment received for ${order.orderNumber}.` });
      else if (outcome.status === 'failed') setMessage({ ok: false, text: outcome.message });
    } catch (err) {
      setMessage({ ok: false, text: getApiError(err).message });
    } finally {
      setBusyId(null);
    }
  };

  const orders = data?.items ?? [];
  const meta = data?.meta;

  return (
    <>
      <Modal onClose={close} title="My orders" maxWidth="max-w-4xl" className="max-h-[90vh] flex flex-col">
        <div className="p-4 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-rose-600" aria-hidden="true" />
            <p className="text-base font-extrabold text-gray-900 uppercase tracking-tight">
              My Orders & Tracking
            </p>
          </div>
          <button
            onClick={close}
            aria-label="Close orders"
            className="p-1 text-gray-400 hover:text-gray-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
          {placedOrderNumber && (
            <p
              role="status"
              className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-4 rounded-xl text-sm font-black"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-200" aria-hidden="true" />
              Order {placedOrderNumber} placed successfully!
            </p>
          )}
          {message && (
            <p
              role={message.ok ? 'status' : 'alert'}
              className={`text-xs font-bold p-3 rounded-lg border ${message.ok ? 'text-emerald-800 bg-emerald-50 border-emerald-200' : 'text-rose-700 bg-rose-50 border-rose-200'}`}
            >
              {message.text}
            </p>
          )}

          {isLoading ? (
            <div className="py-16 flex justify-center" role="status">
              <Loader2 className="w-6 h-6 animate-spin text-rose-600" aria-label="Loading orders" />
            </div>
          ) : orders.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto">
                <Package className="w-8 h-8" aria-hidden="true" />
              </div>
              <p className="text-sm font-extrabold text-gray-900 uppercase">No Orders Placed Yet</p>
              <p className="text-xs text-gray-500">
                When you place orders, they will show up here with live status tracking.
              </p>
            </div>
          ) : (
            <div className={`space-y-6 ${isFetching ? 'opacity-60' : ''}`}>
              {orders.map(order => (
                <OrderTrackingStepper
                  key={order.id}
                  order={order}
                  actions={
                    <>
                      {order.status === 'PENDING_PAYMENT' && (
                        <button
                          onClick={() => handleCompletePayment(order)}
                          disabled={busyId === order.id}
                          className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-extrabold uppercase hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                        >
                          Complete payment
                        </button>
                      )}
                      {CUSTOMER_CANCELLABLE.includes(order.status) && (
                        <button
                          onClick={() => handleCancel(order)}
                          disabled={busyId === order.id}
                          className="px-3 py-1.5 border border-gray-300 text-gray-700 text-xs font-extrabold uppercase hover:border-rose-500 hover:text-rose-600 disabled:opacity-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </>
                  }
                />
              ))}
            </div>
          )}

          {meta && meta.totalPages > 1 && (
            <nav aria-label="Orders pagination" className="flex items-center justify-center gap-3">
              <button
                onClick={() => setPage(p => p - 1)}
                disabled={page <= 1}
                className="flex items-center gap-1 px-3 py-1.5 border rounded-lg text-xs font-bold disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" /> Newer
              </button>
              <span className="text-xs font-bold text-gray-600">
                Page {meta.page} of {meta.totalPages}
              </span>
              <button
                onClick={() => setPage(p => p + 1)}
                disabled={page >= meta.totalPages}
                className="flex items-center gap-1 px-3 py-1.5 border rounded-lg text-xs font-bold disabled:opacity-40"
              >
                Older <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
      </Modal>
      {mockSession && <MockGatewayDialog payment={mockSession.payment} onResolve={mockSession.resolve} />}
    </>
  );
};
