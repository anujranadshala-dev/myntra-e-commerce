import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Product } from '@/types';
import { sessionEnded } from './authSlice';

/**
 * Stores product snapshots (not just ids), because the catalogue is no longer held client-side.
 * Phase 3 moves the wishlist to the API (persisted per user).
 */
interface WishlistState {
  items: Product[];
}

const initialState: WishlistState = { items: [] };

const wishlistSlice = createSlice({
  name: 'wishlist',
  initialState,
  reducers: {
    toggleWishlist(state, action: PayloadAction<Product>) {
      const idx = state.items.findIndex(p => p.id === action.payload.id);
      if (idx === -1) state.items.push(action.payload);
      else state.items.splice(idx, 1);
    },
    removeFromWishlist(state, action: PayloadAction<string>) {
      state.items = state.items.filter(p => p.id !== action.payload);
    },
  },
  extraReducers: builder => {
    builder.addCase(sessionEnded, () => initialState);
  },
});

export const { toggleWishlist, removeFromWishlist } = wishlistSlice.actions;
export default wishlistSlice.reducer;
