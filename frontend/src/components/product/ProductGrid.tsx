import React from 'react';
import { ProductCard } from './ProductCard';
import { Product, FilterState } from '../../types';
import { ArrowUpDown, X, PackageX } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/src/store/hooks';
import { resetFilters, setFilters } from '@/src/store/slices/productSlice';

interface ProductGridProps {
  products: Product[];
  loading?: boolean;
  // filters: FilterState;
  // setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  // resetFilters: () => void;
  onQuickView: (product: Product) => void;
  wishlistIds?: string[];
  onToggleWishlist?: (product: Product) => void;
  onAddToCart?: (product: Product, size: string) => void;
}

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  loading = false,
  // filters,
  // setFilters,
  // resetFilters,
  onQuickView,
  wishlistIds = [],
  onToggleWishlist,
  onAddToCart,
}) => {

    const filters = useAppSelector(state => state.product.filters);
    const dispatch = useAppDispatch();

  const removeBrandChip = (brand: string) => {
    dispatch(setFilters({ ...filters, brands: filters.brands.filter(b => b !== brand) }));
  };

  return (
    <div className="flex-1 space-y-6">
      
      {/* Sorting & Filter Summary Header */}
      <div className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-extrabold text-gray-900 uppercase tracking-wider">
            {filters.category === 'All' ? 'All Products' : filters.category}
            <span className="ml-2 text-xs font-normal text-gray-500 font-sans">
              ({products.length} items found)
            </span>
          </h2>
          {filters.searchQuery && (
            <p className="text-xs text-gray-500 mt-0.5">
              Showing results for "<span className="font-semibold text-rose-600">{filters.searchQuery}</span>"
            </p>
          )}
        </div>

        {/* Sort By Dropdown */}
        <div className="flex items-center gap-2 self-end sm:self-auto">
          <ArrowUpDown className="w-3.5 h-3.5 text-gray-500" />
          <span className="text-xs font-bold text-gray-500 uppercase">Sort By:</span>
          <select
            value={filters.sortBy}
            onChange={e => dispatch(setFilters({ ...filters, sortBy: e.target.value as any }))}
            className="bg-gray-50 border border-gray-200 text-xs font-bold text-gray-800 rounded-md px-3 py-1.5 focus:outline-none focus:border-rose-400 cursor-pointer"
          >
            <option value="popularity">Popularity</option>
            <option value="price-low-high">Price: Low to High</option>
            <option value="price-high-low">Price: High to Low</option>
            <option value="discount">Better Discount</option>
            <option value="newest">New Arrivals</option>
          </select>
        </div>
      </div>

      {/* Active Filter Chips */}
      {(filters.brands.length > 0 || filters.category !== 'All' || filters.discountMin > 0 || filters.minRating > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-gray-400 font-bold uppercase text-[10px]">Active Filters:</span>
          
          {filters.category !== 'All' && (
            <span className="bg-rose-50 text-rose-700 font-bold px-2.5 py-1 rounded-full border border-rose-200 flex items-center gap-1">
              Category: {filters.category}
              <X className="w-3 h-3 cursor-pointer" onClick={() => dispatch(setFilters({ ...filters, category: 'All' }))} />
            </span>
          )}

          {filters.brands.map(b => (
            <span key={b} className="bg-rose-50 text-rose-700 font-bold px-2.5 py-1 rounded-full border border-rose-200 flex items-center gap-1">
              {b}
              <X className="w-3 h-3 cursor-pointer" onClick={() => removeBrandChip(b)} />
            </span>
          ))}

          {filters.discountMin > 0 && (
            <span className="bg-rose-50 text-rose-700 font-bold px-2.5 py-1 rounded-full border border-rose-200 flex items-center gap-1">
              {filters.discountMin}%+ Discount
              <X className="w-3 h-3 cursor-pointer" onClick={() => dispatch(setFilters({ ...filters, discountMin: 0 }))} />
            </span>
          )}

          {filters.minRating > 0 && (
            <span className="bg-rose-50 text-rose-700 font-bold px-2.5 py-1 rounded-full border border-rose-200 flex items-center gap-1">
              {filters.minRating}★ & above
              <X className="w-3 h-3 cursor-pointer" onClick={() => dispatch(setFilters({ ...filters, minRating: 0 }))} />
            </span>
          )}

          <button
            onClick={() => dispatch(resetFilters())}
            className="text-[11px] font-bold text-gray-500 hover:text-rose-600 underline ml-2 cursor-pointer"
          >
            Clear All
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
            <div key={n} className="bg-white border border-gray-100 rounded-xl overflow-hidden shadow-sm animate-pulse">
              <div className="aspect-[3/4] bg-gray-200"></div>
              <div className="p-3 space-y-2">
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                <div className="h-3 bg-gray-200 rounded w-3/4"></div>
                <div className="h-4 bg-gray-200 rounded w-1/3"></div>
              </div>
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        /* Empty State */
        <div className="bg-white border border-gray-100 rounded-xl p-12 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center text-rose-500 mx-auto">
            <PackageX className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-extrabold text-gray-900">No products match your filters</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            Try resetting your price range, clearing brand filters, or searching for broader terms like "shirt", "jeans", or "nike".
          </p>
          <button
            onClick={() => dispatch(resetFilters())}
            className="bg-rose-600 text-white font-bold text-xs uppercase tracking-wider px-6 py-2.5 rounded-lg shadow-md hover:bg-rose-700 transition-colors cursor-pointer"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        /* Products Grid */
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {products.map(product => (
            <ProductCard
              key={product.id}
              product={product}
              onQuickView={onQuickView}
              isWishlisted={wishlistIds.includes(product.id)}
              onToggleWishlist={onToggleWishlist}
              onAddToCart={onAddToCart}
            />
          ))}
        </div>
      )}

    </div>
  );
};
