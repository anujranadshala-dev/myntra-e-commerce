import React, { useState } from 'react';
import { Category, FilterState } from '../../types';
import { Filter, RotateCcw, Search, Star } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/src/store/hooks';
import { setFilters, resetFilters } from '@/src/store/slices/productSlice';

interface ProductFilterSidebarProps {
  // filters: FilterState;
  // setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  // resetFilters: () => void;
  availableBrands: string[];
}

export const ProductFilterSidebar: React.FC<ProductFilterSidebarProps> = ({
  // filters,
  // setFilters,
  // resetFilters,
  availableBrands,
}) => {
  const [brandSearch, setBrandSearch] = useState('');
  const filters = useAppSelector(state => state.product.filters);
  const dispatch = useAppDispatch();

  const filteredBrandsList = availableBrands.filter(b =>
    b.toLowerCase().includes(brandSearch.toLowerCase())
  );

  const handleBrandToggle = (brandName: string) => {
    dispatch(setFilters({ ...filters, brands: filters.brands.includes(brandName) ? filters.brands.filter(b => b !== brandName) : [...filters.brands, brandName] }));
  };

  const categoriesList: Category[] = ['Men', 'Women', 'Kids', 'Home & Living', 'Beauty', 'Footwear'];

  return (
    <aside className="w-full lg:w-64 shrink-0 bg-white border border-[#eaeaec] p-5 space-y-6 self-start shadow-xs">
      
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-[#eaeaec]">
        <div className="flex items-center gap-2 text-[#282c3f] font-black text-xs uppercase tracking-widest">
          <Filter className="w-4 h-4 text-[#ff3f6c]" />
          <span>Filters</span>
        </div>
        <button
          onClick={() => dispatch(resetFilters())}
          className="flex items-center gap-1 text-[11px] font-extrabold text-[#ff3f6c] hover:text-[#282c3f] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>CLEAR ALL</span>
        </button>
      </div>

      {/* Category Filter */}
      <div className="space-y-3 pb-5 border-b border-[#eaeaec]">
        <h4 className="text-[11px] font-black uppercase tracking-wider text-[#282c3f]">Categories</h4>
        <div className="space-y-2">
          <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[#696b79] hover:text-[#ff3f6c]">
            <input
              type="radio"
              name="category"
              checked={filters.category === 'All'}
              onChange={() => dispatch(setFilters({ ...filters, category: 'All' }))}
              className="accent-[#ff3f6c]"
            />
            <span>All Categories</span>
          </label>
          {categoriesList.map(cat => (
            <label key={cat} className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[#696b79] hover:text-[#ff3f6c]">
              <input
                type="radio"
                name="category"
                checked={filters.category === cat}
                onChange={() => dispatch(setFilters({ ...filters, category: cat }))}
                className="accent-[#ff3f6c]"
              />
              <span>{cat}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Brand Filter */}
      <div className="space-y-3 pb-5 border-b border-[#eaeaec]">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-black uppercase tracking-wider text-[#282c3f]">Brand</h4>
        </div>

        {/* Brand search input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#9496a2] absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={brandSearch}
            onChange={e => setBrandSearch(e.target.value)}
            placeholder="Search brand"
            className="w-full bg-[#f5f5f6] border border-transparent focus:border-[#282c3f] text-xs rounded-xs pl-8 pr-2 py-1.5 outline-none font-medium text-[#282c3f]"
          />
        </div>

        <div className="max-h-40 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
          {filteredBrandsList.map(brand => (
            <label key={brand} className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[#696b79] hover:text-[#ff3f6c]">
              <input
                type="checkbox"
                checked={filters.brands.includes(brand)}
                onChange={() => handleBrandToggle(brand)}
                className="accent-[#ff3f6c]"
              />
              <span>{brand}</span>
            </label>
          ))}
          {filteredBrandsList.length === 0 && (
            <p className="text-[11px] text-[#9496a2] italic">No brand matches search</p>
          )}
        </div>
      </div>

      {/* Price Range Slider */}
      <div className="space-y-3 pb-5 border-b border-[#eaeaec]">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-black uppercase tracking-wider text-[#282c3f]">Price</h4>
          <span className="text-xs font-black text-[#ff3f6c]">Up to ₹{filters.priceRange[1]}</span>
        </div>
        <input
          type="range"
          min="300"
          max="10000"
          step="100"
          value={filters.priceRange[1]}
          onChange={e =>
            dispatch(setFilters({ ...filters, priceRange: [filters.priceRange[0], Number(e.target.value)] }))
          }
          className="w-full accent-[#ff3f6c] cursor-pointer"
        />
        <div className="flex justify-between text-[11px] text-[#9496a2] font-semibold">
          <span>₹300</span>
          <span>₹10,000</span>
        </div>
      </div>

      {/* Discount Filter */}
      <div className="space-y-3 pb-5 border-b border-[#eaeaec]">
        <h4 className="text-[11px] font-black uppercase tracking-wider text-[#282c3f]">Discount Range</h4>
        <div className="space-y-2">
          {[
            { label: '10% and above', val: 10 },
            { label: '30% and above', val: 30 },
            { label: '50% and above', val: 50 },
            { label: '60% and above', val: 60 },
          ].map(d => (
            <label key={d.val} className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[#696b79] hover:text-[#ff3f6c]">
              <input
                type="radio"
                name="discount"
                checked={filters.discountMin === d.val}
                onChange={() => dispatch(setFilters({ ...filters, discountMin: d.val }))}
                className="accent-[#ff3f6c]"
              />
              <span>{d.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Customer Rating Filter */}
      <div className="space-y-3">
        <h4 className="text-[11px] font-black uppercase tracking-wider text-[#282c3f]">Ratings</h4>
        <div className="space-y-2">
          {[4, 3, 2].map(star => (
            <label key={star} className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-[#696b79] hover:text-[#ff3f6c]">
              <input
                type="radio"
                name="rating"
                checked={filters.minRating === star}
                onChange={() => dispatch(setFilters({ ...filters, minRating: star }))}
                className="accent-[#ff3f6c]"
              />
              <span className="flex items-center gap-1">
                {star} <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> & above
              </span>
            </label>
          ))}
        </div>
      </div>

    </aside>
  );
};

