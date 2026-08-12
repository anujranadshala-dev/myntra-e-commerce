import { configureStore } from '@reduxjs/toolkit';
import wishlistReducer from './slices/wishlistSlice';
import productReducer from './slices/productSlice'; // Assuming you have a productReducer imported from productSlice
import authReducer from './slices/authSlice'; // Assuming you have an authReducer imported from authSlice
import filterReducer from './slices/filterSlice'; // Assuming you have a filterReducer imported from filterSlice

export const store = configureStore({
    reducer: {
        wishlist: wishlistReducer,
        product: productReducer, // Assuming you have a productReducer imported from productSlice
        filter: filterReducer, // Assuming you have a filterReducer imported from filterSlice
        auth: authReducer, // Assuming you have an authReducer imported from authSlice
    }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;