import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { FilterState } from '@/types';
import { PRICE_SLIDER } from '@/constants/catalog';

interface FilterSliceState {
  filters: FilterState;
  page: number;
}

export const initialFilters: FilterState = {
  search: '',
  category: 'All',
  gender: 'All',
  brands: [],
  maxPrice: PRICE_SLIDER.max,
  discountMin: 0,
  minRating: 0,
  sortBy: 'relevance',
};

const initialState: FilterSliceState = { filters: initialFilters, page: 1 };

const filterSlice = createSlice({
  name: 'filter',
  initialState,
  reducers: {
    /** Merges a partial update. Any filter change goes back to page 1 (page 7 of the old results is meaningless). */
    setFilters(state, action: PayloadAction<Partial<FilterState>>) {
      state.filters = { ...state.filters, ...action.payload };
      state.page = 1;
    },
    toggleBrand(state, action: PayloadAction<string>) {
      const brands = state.filters.brands;
      const idx = brands.indexOf(action.payload);
      if (idx === -1) brands.push(action.payload);
      else brands.splice(idx, 1);
      state.page = 1;
    },
    setPage(state, action: PayloadAction<number>) {
      state.page = Math.max(1, action.payload);
    },
    resetFilters() {
      return initialState;
    },
  },
});

export const { setFilters, toggleBrand, setPage, resetFilters } = filterSlice.actions;
export default filterSlice.reducer;
