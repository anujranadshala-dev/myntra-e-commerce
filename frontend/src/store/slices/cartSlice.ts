import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { CartItem, Product } from '@/types';
import { COUPONS, MAX_QTY_PER_ITEM } from '@/constants/catalog';
import { sessionEnded } from './authSlice';
import { placeOrder } from './orderSlice';

interface CartState {
  cartItems: CartItem[];
  isCartOpen: boolean;
  appliedCouponCode: string | null;
}

const initialState: CartState = {
  cartItems: [],
  isCartOpen: false,
  appliedCouponCode: null,
};

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    addToCart(state, action: PayloadAction<{ product: Product; size: string; userId?: string }>) {
      const { product, size, userId } = action.payload;
      const existing = state.cartItems.find(i => i.productId === product.id && i.size === size);
      if (existing) {
        existing.quantity = Math.min(existing.quantity + 1, MAX_QTY_PER_ITEM);
      } else {
        state.cartItems.push({
          id: crypto.randomUUID(),
          productId: product.id,
          product,
          size,
          quantity: 1,
          userId,
        });
      }
    },
    updateQuantity(state, action: PayloadAction<{ id: string; quantity: number }>) {
      const { id, quantity } = action.payload;
      if (quantity <= 0) {
        state.cartItems = state.cartItems.filter(i => i.id !== id);
        return;
      }
      const item = state.cartItems.find(i => i.id === id);
      if (item) item.quantity = Math.min(quantity, MAX_QTY_PER_ITEM);
    },
    removeFromCart(state, action: PayloadAction<string>) {
      state.cartItems = state.cartItems.filter(i => i.id !== action.payload);
    },
    clearCart(state) {
      state.cartItems = [];
      state.appliedCouponCode = null;
    },
    applyCoupon(state, action: PayloadAction<string | null>) {
      const code = action.payload?.trim().toUpperCase() ?? null;
      state.appliedCouponCode = code && COUPONS.some(c => c.code === code) ? code : null;
    },
    setIsCartOpen(state, action: PayloadAction<boolean>) {
      state.isCartOpen = action.payload;
    },
  },
  extraReducers: builder => {
    builder
      .addCase(sessionEnded, () => initialState)
      .addCase(placeOrder, state => {
        state.cartItems = [];
        state.appliedCouponCode = null;
      });
  },
});

export const { addToCart, updateQuantity, removeFromCart, clearCart, applyCoupon, setIsCartOpen } =
  cartSlice.actions;
export default cartSlice.reducer;
