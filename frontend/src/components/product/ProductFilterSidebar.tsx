import React, { useState } from 'react';
import { Filter, RotateCcw, Search, Star } from 'lucide-react';
import { CATEGORIES, PRICE_SLIDER } from '@/constants/catalog';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { resetFilters, setFilters, toggleBrand } from '@/store/slices/filterSlice';
import { useProductListing } from '@/hooks/useProductListing';
import { formatPrice } from '@/utils/format';

const DISCOUNT_OPTIONS = [10, 30, 50, 60];
const RATING_OPTIONS = [4, 3, 2];

const optionClass =
  'flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[#696b79] hover:text-[#d81b55]';
const headingClass = 'text-[11px] font-black uppercase tracking-wider text-[#282c3f]';

export const ProductFilterSidebar: React.FC = () => {
  const dispatch = useAppDispatch();
  const filters = useAppSelector(state => state.filter.filters);
  // Facet counts come from the API and ignore the brand filter itself, so other brands stay selectable.
  const { data } = useProductListing();
  const facetBrands = data?.meta.facets.brands ?? [];
  // Keep selected brands visible even if the current results have none of them.
  const brands = [
    ...facetBrands,
    ...filters.brands.filter(b => !facetBrands.some(f => f.name === b)).map(name => ({ name, count: 0 })),
  ];
  const [brandSearch, setBrandSearch] = useState('');

  const visibleBrands = brands.filter(b => b.name.toLowerCase().includes(brandSearch.toLowerCase()));

  return (
    <aside
      aria-label="Filters"
      className="w-full lg:w-64 shrink-0 bg-white border border-[#eaeaec] p-5 space-y-6 self-start shadow-xs"
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-[#eaeaec]">
        <div className="flex items-center gap-2 text-[#282c3f] font-black text-xs uppercase tracking-widest">
          <Filter className="w-4 h-4 text-[#d81b55]" aria-hidden="true" />
          <span>Filters</span>
        </div>
        <button
          onClick={() => dispatch(resetFilters())}
          className="flex items-center gap-1 text-[11px] font-extrabold text-[#d81b55] hover:text-[#282c3f] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>CLEAR ALL</span>
        </button>
      </div>

      {/* Category */}
      <fieldset className="space-y-3 pb-5 border-b border-[#eaeaec]">
        <legend className={`${headingClass} mb-3`}>Categories</legend>
        <div className="space-y-2">
          {(['All', ...CATEGORIES] as const).map(cat => (
            <label key={cat} className={optionClass}>
              <input
                type="radio"
                name="category"
                checked={filters.category === cat}
                onChange={() => dispatch(setFilters({ category: cat }))}
                className="accent-[#d81b55]"
              />
              <span>{cat === 'All' ? 'All Categories' : cat}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Brand */}
      <fieldset className="space-y-3 pb-5 border-b border-[#eaeaec]">
        <legend className={`${headingClass} mb-3`}>Brand</legend>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#696b79] absolute left-2.5 top-2.5" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search brands"
            value={brandSearch}
            onChange={e => setBrandSearch(e.target.value)}
            placeholder="Search brand"
            className="w-full bg-[#f5f5f6] border border-transparent focus:border-[#282c3f] text-xs rounded-xs pl-8 pr-2 py-1.5 outline-none font-medium text-[#282c3f]"
          />
        </div>
        <div className="max-h-48 overflow-y-auto space-y-2 p-1 pr-2 -mx-1 custom-scrollbar">
          {visibleBrands.map(({ name, count }) => (
            <label key={name} className={optionClass}>
              <input
                type="checkbox"
                checked={filters.brands.includes(name)}
                onChange={() => dispatch(toggleBrand(name))}
                className="accent-[#d81b55]"
              />
              <span className="flex-1">{name}</span>
              <span className="text-[10px] text-[#696b79]">{count}</span>
            </label>
          ))}
          {visibleBrands.length === 0 && (
            <p className="text-[11px] text-[#696b79] italic">No brand matches search</p>
          )}
        </div>
      </fieldset>

      {/* Price */}
      <div className="space-y-3 pb-5 border-b border-[#eaeaec]">
        <div className="flex items-center justify-between">
          <label htmlFor="price-range" className={headingClass}>
            Price
          </label>
          <span className="text-xs font-black text-[#d81b55]">Up to {formatPrice(filters.maxPrice)}</span>
        </div>
        <input
          id="price-range"
          type="range"
          min={PRICE_SLIDER.min}
          max={PRICE_SLIDER.max}
          step={PRICE_SLIDER.step}
          value={filters.maxPrice}
          onChange={e => dispatch(setFilters({ maxPrice: Number(e.target.value) }))}
          className="w-full accent-[#d81b55] cursor-pointer"
        />
        <div className="flex justify-between text-[11px] text-[#696b79] font-semibold">
          <span>{formatPrice(PRICE_SLIDER.min)}</span>
          <span>{formatPrice(PRICE_SLIDER.max)}</span>
        </div>
      </div>

      {/* Discount */}
      <fieldset className="space-y-3 pb-5 border-b border-[#eaeaec]">
        <legend className={`${headingClass} mb-3`}>Discount Range</legend>
        <div className="space-y-2">
          {[0, ...DISCOUNT_OPTIONS].map(val => (
            <label key={val} className={optionClass}>
              <input
                type="radio"
                name="discount"
                checked={filters.discountMin === val}
                onChange={() => dispatch(setFilters({ discountMin: val }))}
                className="accent-[#d81b55]"
              />
              <span>{val === 0 ? 'Any discount' : `${val}% and above`}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Rating */}
      <fieldset className="space-y-3">
        <legend className={`${headingClass} mb-3`}>Ratings</legend>
        <div className="space-y-2">
          {[0, ...RATING_OPTIONS].map(star => (
            <label key={star} className={optionClass}>
              <input
                type="radio"
                name="rating"
                checked={filters.minRating === star}
                onChange={() => dispatch(setFilters({ minRating: star }))}
                className="accent-[#d81b55]"
              />
              {star === 0 ? (
                <span>Any rating</span>
              ) : (
                <span className="flex items-center gap-1">
                  {star} <Star className="w-3 h-3 fill-amber-400 text-amber-400" aria-label="stars" /> & above
                </span>
              )}
            </label>
          ))}
        </div>
      </fieldset>
    </aside>
  );
};
