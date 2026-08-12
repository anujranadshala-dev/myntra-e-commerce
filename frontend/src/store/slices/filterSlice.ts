import { createSelector, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Product, FilterState } from '../../types';
import { RootState } from '../store';

interface filterState {
    filters: FilterState;
}

const initialState: filterState = {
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
    },
};

const filterSlice = createSlice({
    name: 'filter',
    initialState,
    reducers: {
        setFilters(state, action: PayloadAction<Partial<FilterState>>) {
            state.filters = { ...state.filters, ...action.payload };
        },
        // Action to reset filters back to initial state
        resetFilters(state) {
            state.filters = initialState.filters;
        },
    }
})

export const { setFilters, resetFilters } = filterSlice.actions; // Corrected: Single export statement
export default filterSlice.reducer;

const selectProducts = (state: RootState) => state.product.products;
const selectFilters = (state: RootState) => state.filter.filters;


export const filterProducts = createSelector([selectProducts, selectFilters], (products, filters) => {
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