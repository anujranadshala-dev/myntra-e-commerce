import { configureStore, createListenerMiddleware } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { baseApi } from '@/api/baseApi';
import authReducer, { sessionEnded, sessionStarted } from './slices/authSlice';
import filterReducer from './slices/filterSlice';
import uiReducer from './slices/uiSlice';

/**
 * Session changes and the API cache:
 *  - logout/expiry → wipe the whole cache, so the next person on this browser never sees the previous user's bag
 *  - login → refetch user-scoped data (cart, wishlist, addresses, orders)
 */
const sessionListener = createListenerMiddleware();
sessionListener.startListening({
  actionCreator: sessionEnded,
  effect: (_action, api) => {
    api.dispatch(baseApi.util.resetApiState());
  },
});
sessionListener.startListening({
  actionCreator: sessionStarted,
  effect: (_action, api) => {
    api.dispatch(baseApi.util.invalidateTags(['Cart', 'Wishlist', 'Addresses', 'Orders']));
  },
});

export const makeStore = () =>
  configureStore({
    reducer: {
      [baseApi.reducerPath]: baseApi.reducer,
      auth: authReducer,
      filter: filterReducer,
      ui: uiReducer,
    },
    middleware: getDefaultMiddleware =>
      getDefaultMiddleware().prepend(sessionListener.middleware).concat(baseApi.middleware),
  });

export const store = makeStore();
// Refetch on window focus / reconnect for queries that opt in.
setupListeners(store.dispatch);

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
