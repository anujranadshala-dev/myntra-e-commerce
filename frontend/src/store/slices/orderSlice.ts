import { createAction, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Order, OrderStatus } from '@/types';
import { sessionEnded } from './authSlice';

/**
 * Declared with createAction (not inside the slice) so cartSlice can react to it
 * without a circular import of the slice object.
 */
export const placeOrder = createAction<Order>('order/placeOrder');

interface OrderState {
  orders: Order[];
  lastPlacedOrderId: string | null;
}

const initialState: OrderState = {
  orders: [],
  lastPlacedOrderId: null,
};

const orderSlice = createSlice({
  name: 'order',
  initialState,
  reducers: {
    dismissOrderBanner(state) {
      state.lastPlacedOrderId = null;
    },
    updateOrderStatus(state, action: PayloadAction<{ orderId: string; status: OrderStatus; note?: string }>) {
      const order = state.orders.find(o => o.id === action.payload.orderId);
      if (!order) return;
      order.orderStatus = action.payload.status;
      order.statusHistory.push({
        status: action.payload.status,
        timestamp: new Date().toISOString(),
        note: action.payload.note,
      });
    },
  },
  extraReducers: builder => {
    builder
      .addCase(placeOrder, (state, action) => {
        state.orders.unshift(action.payload);
        state.lastPlacedOrderId = action.payload.id;
      })
      .addCase(sessionEnded, () => initialState);
  },
});

export const { dismissOrderBanner, updateOrderStatus } = orderSlice.actions;
export default orderSlice.reducer;
