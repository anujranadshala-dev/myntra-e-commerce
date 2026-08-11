import { configureStore } from '@reduxjs/toolkit';
import wishlistReducer from './slices/wishlistSlice';
import productReducer from './slices/productSlice'; // Assuming you have a productReducer imported from productSlice

export const store = configureStore({
    reducer: {
        wishlist: wishlistReducer,
        product: productReducer, // Assuming you have a productReducer imported from productSlice
    }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;