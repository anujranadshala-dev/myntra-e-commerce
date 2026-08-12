import { configureStore } from '@reduxjs/toolkit';
import wishlistReducer from './slices/wishlistSlice';
import productReducer from './slices/productSlice'; // Assuming you have a productReducer imported from productSlice
import authReducer from './slices/authSlice'; // Assuming you have an authReducer imported from authSlice

export const store = configureStore({
    reducer: {
        wishlist: wishlistReducer,
        product: productReducer, // Assuming you have a productReducer imported from productSlice
        auth: authReducer, // Assuming you have an authReducer imported from authSlice
    }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;