import React from 'react';
import { ArrowUpDown, X, PackageX, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { ProductCard } from './ProductCard';
import { SortOption } from '@/types';
import { SORT_OPTIONS, PRICE_SLIDER } from '@/constants/catalog';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { resetFilters, setFilters, setPage, toggleBrand } from '@/store/slices/filterSlice';
import { useProductListing } from '@/hooks/useProductListing';
import { getApiError } from '@/api/baseApi';
import { formatPrice } from '@/utils/format';

const Chip: React.FC<{ label: string; onRemove: () => void }> = ({ label, onRemove }) => (
  <span className="bg-rose-50 text-rose-700 font-bold px-2.5 py-1 rounded-full border border-rose-200 flex items-center gap-1">
    {label}
    <button onClick={onRemove} aria-label={`Remove filter ${label}`} className="cursor-pointer">
      <X className="w-3 h-3" />
    </button>
  </span>
);

export const ProductGrid: React.FC = () => {
  const dispatch = useAppDispatch();
  const filters = useAppSelector(state => state.filter.filters);
  const { data, isLoading, isFetching, isError, error, refetch } = useProductListing();
  const products = data?.items ?? [];
  const meta = data?.meta;
  const priceFiltered = filters.maxPrice < PRICE_SLIDER.max;
  const hasActiveFilters =
    !!filters.search ||
    filters.category !== 'All' ||
    filters.brands.length > 0 ||
    filters.discountMin > 0 ||
    filters.minRating > 0;

  const goToPage = (page: number) => {
    dispatch(setPage(page));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className="flex-1 space-y-6" aria-label="Products">
      {/* Sorting & Filter Summary Header */}
      <div className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-extrabold text-gray-900 uppercase tracking-wider">
            {filters.category === 'All' ? 'All Products' : filters.category}
            <span className="ml-2 text-xs font-normal text-gray-500 font-sans" aria-live="polite">
              {meta ? `(${meta.total.toLocaleString('en-IN')} items)` : ''}
            </span>
          </h2>
          {filters.search && (
            <p className="text-xs text-gray-500 mt-0.5">
              Showing results for "<span className="font-semibold text-rose-600">{filters.search}</span>"
            </p>
          )}
        </div>

        <label className="flex items-center gap-2 self-end sm:self-auto">
          <ArrowUpDown className="w-3.5 h-3.5 text-gray-500" aria-hidden="true" />
          <span className="text-xs font-bold text-gray-500 uppercase">Sort By:</span>
          <select
            value={filters.sortBy}
            onChange={e => dispatch(setFilters({ sortBy: e.target.value as SortOption }))}
            className="bg-gray-50 border border-gray-200 text-xs font-bold text-gray-800 rounded-md px-3 py-1.5 focus:outline-none focus:border-rose-400 cursor-pointer"
          >
            {SORT_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Active Filter Chips */}
      {(hasActiveFilters || priceFiltered) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-gray-400 font-bold uppercase text-[10px]">Active Filters:</span>
          {filters.search && (
            <Chip label={`"${filters.search}"`} onRemove={() => dispatch(setFilters({ search: '' }))} />
          )}
          {filters.category !== 'All' && (
            <Chip
              label={`Category: ${filters.category}`}
              onRemove={() => dispatch(setFilters({ category: 'All' }))}
            />
          )}
          {filters.brands.map(b => (
            <Chip key={b} label={b} onRemove={() => dispatch(toggleBrand(b))} />
          ))}
          {priceFiltered && (
            <Chip
              label={`Under ${formatPrice(filters.maxPrice)}`}
              onRemove={() => dispatch(setFilters({ maxPrice: PRICE_SLIDER.max }))}
            />
          )}
          {filters.discountMin > 0 && (
            <Chip
              label={`${filters.discountMin}%+ Discount`}
              onRemove={() => dispatch(setFilters({ discountMin: 0 }))}
            />
          )}
          {filters.minRating > 0 && (
            <Chip
              label={`${filters.minRating}★ & above`}
              onRemove={() => dispatch(setFilters({ minRating: 0 }))}
            />
          )}
          <button
            onClick={() => dispatch(resetFilters())}
            className="text-[11px] font-bold text-gray-500 hover:text-rose-600 underline ml-2 cursor-pointer"
          >
            Clear All
          </button>
        </div>
      )}

      {isError ? (
        <div
          role="alert"
          className="bg-white border border-rose-100 rounded-xl p-12 text-center space-y-4 shadow-sm"
        >
          <h3 className="text-lg font-extrabold text-gray-900">Couldn't load products</h3>
          <p className="text-xs text-gray-500">{getApiError(error).message}</p>
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-2 bg-rose-600 text-white font-bold text-xs uppercase tracking-wider px-6 py-2.5 rounded-lg shadow-md hover:bg-rose-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Retry
          </button>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6" aria-busy="true">
          {Array.from({ length: 8 }, (_, n) => (
            <div
              key={n}
              className="bg-white border border-gray-100 rounded-xl overflow-hidden shadow-sm animate-pulse"
            >
              <div className="aspect-[3/4] bg-gray-200" />
              <div className="p-3 space-y-2">
                <div className="h-4 bg-gray-200 rounded w-1/2" />
                <div className="h-3 bg-gray-200 rounded w-3/4" />
                <div className="h-4 bg-gray-200 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="bg-white border border-gray-100 rounded-xl p-12 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center text-rose-500 mx-auto">
            <PackageX className="w-8 h-8" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-extrabold text-gray-900">No products match your filters</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            Try widening your price range, clearing brand filters, or searching for broader terms like
            "shirt", "jeans", or "nike".
          </p>
          <button
            onClick={() => dispatch(resetFilters())}
            className="bg-rose-600 text-white font-bold text-xs uppercase tracking-wider px-6 py-2.5 rounded-lg shadow-md hover:bg-rose-700 transition-colors cursor-pointer"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <>
          {/* Keep showing the previous results while the next page/filter loads (no layout jump). */}
          <div
            className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6 transition-opacity ${isFetching ? 'opacity-60' : ''}`}
            aria-busy={isFetching}
          >
            {products.map(product => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          {meta && meta.totalPages > 1 && (
            <nav aria-label="Pagination" className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => goToPage(meta.page - 1)}
                disabled={meta.page <= 1 || isFetching}
                className="flex items-center gap-1 px-4 py-2 bg-white border border-gray-200 rounded-lg text-xs font-bold disabled:opacity-40 hover:border-gray-400 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" /> Previous
              </button>
              <span className="text-xs font-bold text-gray-600" aria-current="page">
                Page {meta.page} of {meta.totalPages}
              </span>
              <button
                onClick={() => goToPage(meta.page + 1)}
                disabled={meta.page >= meta.totalPages || isFetching}
                className="flex items-center gap-1 px-4 py-2 bg-white border border-gray-200 rounded-lg text-xs font-bold disabled:opacity-40 hover:border-gray-400 cursor-pointer"
              >
                Next <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
};
