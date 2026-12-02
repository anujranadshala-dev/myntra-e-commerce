import { createSlice, PayloadAction } from '@reduxjs/toolkit';

/** Purely presentational state. All business data (cart, wishlist, orders) lives in the RTK Query cache. */
interface UiState {
  isCartOpen: boolean;
}

const initialState: UiState = { isCartOpen: false };

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setIsCartOpen(state, action: PayloadAction<boolean>) {
      state.isCartOpen = action.payload;
    },
  },
});

export const { setIsCartOpen } = uiSlice.actions;
export default uiSlice.reducer;
