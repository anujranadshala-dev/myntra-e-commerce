import { createSelector, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Product, FilterState } from '../../types';

interface productState {
    products: Product[];
    filters: FilterState;
}

const initialState: productState = {
    products: [],
    filters: {
        search: '',
        searchQuery: '',
        category: 'All',
        subCategory: 'All',
        gender: 'All',
        brands: [],
        priceRange: [0, 10000],
        discountMin: 0,
        minPrice: 0,
        maxPrice: 10000,
        minRating: 0,
        sortBy: 'relevance',
    }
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
        setFilters(state, action: PayloadAction<Partial<FilterState>>) {
            state.filters = { ...state.filters, ...action.payload };
        },
        // Action to reset filters back to initial state
        resetFilters(state) {
            state.filters = initialState.filters;
        },
    }
})

export const { setProducts, addProduct, removeProduct, updateProduct, setFilters, resetFilters} = productSlice.actions; // Corrected: Single export statement
export default productSlice.reducer;

const products = (state: { product: productState }) => state.product.products;
const filters = (state: { product: productState }) => state.product.filters;


export const filterProducts = createSelector([products, filters], (products, filters) => {
    // Example filter logic: return products that are in stock
    return products
        .filter((product: Product) => {
            if (filters.search) {
                const q = filters.search.toLowerCase();
                const matchTitle = product.title.toLowerCase().includes(q);
                const matchBrand = product.brand.toLowerCase().includes(q);
                const matchCategory = product.category.toLowerCase().includes(q);
                if (!matchTitle && !matchBrand && !matchCategory) return false;
            }

            if (filters.category !== 'All' && product.category !== filters.category) return false;
            if (filters.gender !== 'All') {
                if (product.gender !== filters.gender && product.gender !== 'Unisex') {
                    return false;
                }
            }
            if (filters.brands.length > 0 && !filters.brands.includes(product.brand)) return false;
            if (product.price < filters.minPrice || product.price > filters.maxPrice) return false;
            if (product.rating < filters.minRating) return false;

            return true;
        })
        .sort((a: Product, b: Product) => {
            if (filters.sortBy === 'price-low') return a.price - b.price;
            if (filters.sortBy === 'price-high') return b.price - a.price;
            if (filters.sortBy === 'rating') return b.rating - a.rating;
            if (filters.sortBy === 'discount') return (b.discountPercentage || 0) - (a.discountPercentage || 0);
            return 0; // relevance
        });
});