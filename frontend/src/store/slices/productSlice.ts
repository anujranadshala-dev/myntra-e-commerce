import { createSelector, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Product, FilterState } from '../../types';

interface productState {
    products: Product[];
    selectedProductPDP: Product | null;
}

const initialState: productState = {
    products: [],
    selectedProductPDP: null,
};

const productSlice = createSlice({
    name: 'product',
    initialState,
    reducers: {
        setProducts: (state, action: PayloadAction<Product[]>) => {
            state.products = action.payload;
        },
        addProduct: (state, action: PayloadAction<Product>) => {
            state.products.push(action.payload);
        },
        removeProduct: (state, action: PayloadAction<string>) => {
            state.products = state.products.filter(product => product.id !== action.payload);
        },
        updateProduct: (state, action: PayloadAction<Product>) => {
            const { id, ...updatedFields } = action.payload;
            const existingProductIndex = state.products.findIndex(product => product.id === id);
            if (existingProductIndex !== -1) {
                state.products[existingProductIndex] = { ...state.products[existingProductIndex], ...updatedFields };
            }
        },
        setSelectedProductPDP: (state, action: PayloadAction<Product | null>) => {
            state.selectedProductPDP = action.payload;
        },
    }
})

export const { setProducts, addProduct, removeProduct, updateProduct, setSelectedProductPDP} = productSlice.actions; // Corrected: Single export statement
export default productSlice.reducer;