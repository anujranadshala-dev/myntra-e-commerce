import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { User } from '@/types';

interface AuthState {
  user: User | null;
  /** Kept in memory only, never in localStorage, so an XSS bug can't steal a persisted token. */
  accessToken: string | null;
  /**
   * 'restoring': on app start, trying to resume the session from the httpOnly refresh cookie.
   * Route guards wait for this, so deep links like /orders don't bounce to the login modal on reload.
   */
  status: 'restoring' | 'authenticated' | 'anonymous';
  isAuthOpen: boolean;
}

const initialState: AuthState = {
  user: null,
  accessToken: null,
  status: 'restoring',
  isAuthOpen: false,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    /** After login, register or a successful token refresh. */
    sessionStarted(state, action: PayloadAction<{ user: User; accessToken: string }>) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
      state.status = 'authenticated';
      state.isAuthOpen = false;
    },
    /** After logout or when the session can't be refreshed. The store listener clears the API cache on this. */
    sessionEnded(state) {
      state.user = null;
      state.accessToken = null;
      state.status = 'anonymous';
    },
    /** Profile edits (name, mobile, photo, addresses) return the updated user. */
    userUpdated(state, action: PayloadAction<User>) {
      state.user = action.payload;
    },
    setIsAuthOpen(state, action: PayloadAction<boolean>) {
      state.isAuthOpen = action.payload;
    },
  },
});

export const { sessionStarted, sessionEnded, setIsAuthOpen, userUpdated } = authSlice.actions;
export default authSlice.reducer;

export const isSellerRole = (user: User | null | undefined) =>
  user?.role === 'seller' || user?.role === 'admin';
