import React, { useState, useEffect, useRef } from 'react';
import { Search, Heart, ShoppingBag, User as UserIcon, X, ChevronRight, LogOut, ShieldCheck, Package } from 'lucide-react';
import { Category, FilterState, User } from '../../types';
import { useAppDispatch, useAppSelector } from '@/src/store/hooks';
import { setIsWishlistOpen } from '@/src/store/slices/wishlistSlice';
import { setFilters } from '@/src/store/slices/productSlice';

interface NavbarProps {
  // user: User | null;
  wishlistCount: number;
  cartCount: number;
  // filters: FilterState;
  // setFilters: React.Dispatch<React.SetStateAction<FilterState>>;
  onOpenAuth: () => void;
  // onOpenWishlist: () => void;
  onOpenOrders: () => void;
  onOpenAdmin: () => void;
  onOpenCart: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  // user,
  wishlistCount,
  cartCount,
  // filters,
  // setFilters,
  onOpenAuth,
  // onOpenWishlist,
  onOpenOrders,
  onOpenAdmin,
  onOpenCart,
  onLogout,
}) => {
  const user = useAppSelector(state => state.auth.user);
  const isAdmin = user?.seller === true;

  const filters = useAppSelector(state => state.product.filters);

  const [searchInput, setSearchInput] = useState(filters.search);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeMegaCategory, setActiveMegaCategory] = useState<Category | null>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const dispatch = useAppDispatch();

  const suggestions = ['Shirts', 'Shoes', 'Nike', 'Roadster', 'Jackets', 'Dresses'].filter(
    item => searchInput.trim().length > 0 && item.toLowerCase().includes(searchInput.toLowerCase())
  );

  const handleSuggestionClick = (term: string) => {
    setSearchInput(term);
    // setFilters(prev => ({ ...prev, search: term, searchQuery: term }));
    dispatch(setFilters({ search: term, searchQuery: term }));
    setShowSuggestions(false);
  };

  const openWishlist = () => {
    if (user) {
      dispatch(setIsWishlistOpen(true));
    } else {
      onOpenAuth();
    }
  }

  // Debounced search input handler
  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch(setFilters({ ...filters, searchQuery: searchInput }));
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  // Click outside search suggestions
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectCategory = (cat: Category) => {
    dispatch(setFilters({ ...filters, category: cat }));
    setActiveMegaCategory(null);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#eaeaec] shadow-xs font-sans h-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full">
        <div className="flex items-center justify-between h-full">
          
          {/* Logo & Brand */}
          <div className="flex items-center gap-8">
            <button
              onClick={() => {
                dispatch(setFilters({ category: 'All', searchQuery: '' }));
                setSearchInput('');
              }}
              className="flex items-center gap-2 group text-left cursor-pointer focus:outline-none"
            >
              <div className="w-11 h-11 bg-[#ff3f6c] flex items-center justify-center text-white font-black text-2xl shadow-sm group-hover:scale-105 transition-transform rounded-xs">
                <svg viewBox="0 0 100 100" className="w-7 h-7 fill-white">
                  <path d="M50 0 L100 50 L50 100 L0 50 Z" />
                </svg>
              </div>
              <div className="hidden sm:block">
                <span className="text-xl font-black tracking-tight text-[#282c3f] block leading-none font-editorial italic">MYNTRA</span>
                <span className="text-[9px] font-extrabold text-[#ff3f6c] tracking-widest uppercase">Editorial Collective</span>
              </div>
            </button>

            {/* Mega Menu Navigation */}
            <nav className="hidden lg:flex items-center space-x-1 text-xs font-bold uppercase tracking-wider text-[#282c3f]">
              {(['Men', 'Women', 'Kids', 'Home & Living', 'Beauty', 'Footwear'] as Category[]).map(cat => (
                <div
                  key={cat}
                  className="relative h-20 flex items-center group px-3"
                  onMouseEnter={() => setActiveMegaCategory(cat)}
                  onMouseLeave={() => setActiveMegaCategory(null)}
                >
                  <button
                    onClick={() => handleSelectCategory(cat)}
                    className={`hover:text-[#ff3f6c] transition-colors py-7 border-b-[3px] font-semibold text-[13px] tracking-wide relative ${
                      filters.category === cat ? 'border-[#ff3f6c] text-[#ff3f6c]' : 'border-transparent text-[#282c3f]'
                    }`}
                  >
                    {cat}
                    {cat === 'Women' && (
                      <span className="absolute top-3 -right-3 text-[9px] font-extrabold text-[#ff905a] tracking-normal uppercase">NEW</span>
                    )}
                  </button>

                  {/* Mega Menu Dropdown */}
                  {activeMegaCategory === cat && (
                    <div className="absolute top-full left-0 w-80 bg-white shadow-xl border border-[#eaeaec] p-5 grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2 duration-150 z-50">
                      <div>
                        <h4 className="text-[11px] font-extrabold text-[#ff3f6c] uppercase mb-2 border-b border-[#eaeaec] pb-1">Top Picks</h4>
                        <ul className="space-y-1.5 text-[#696b79] font-medium normal-case text-xs">
                          <li className="hover:text-[#ff3f6c] cursor-pointer" onClick={() => handleSelectCategory(cat)}>Trending Collection</li>
                          <li className="hover:text-[#ff3f6c] cursor-pointer" onClick={() => handleSelectCategory(cat)}>New Arrivals</li>
                          <li className="hover:text-[#ff3f6c] cursor-pointer" onClick={() => handleSelectCategory(cat)}>Best Sellers</li>
                        </ul>
                      </div>
                      <div>
                        <h4 className="text-[11px] font-extrabold text-[#282c3f] uppercase mb-2 border-b border-[#eaeaec] pb-1">Discounts</h4>
                        <ul className="space-y-1.5 text-[#696b79] font-medium normal-case text-xs">
                          <li className="hover:text-[#ff3f6c] cursor-pointer" onClick={() => handleSelectCategory(cat)}>Flat 50% Off</li>
                          <li className="hover:text-[#ff3f6c] cursor-pointer" onClick={() => handleSelectCategory(cat)}>Under ₹999</li>
                          <li className="hover:text-[#ff3f6c] cursor-pointer" onClick={() => handleSelectCategory(cat)}>Buy 1 Get 1</li>
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </nav>
          </div>

          {/* Search Bar with Suggestions */}
          <div className="flex-1 max-w-md mx-4 relative" ref={searchRef}>
            <div className="relative flex items-center">
              <Search className="absolute left-3 w-4 h-4 text-[#9496a2] pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={e => {
                  setSearchInput(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                placeholder="Search for products, brands and more"
                className="w-full bg-[#f5f5f6] border border-transparent focus:bg-white focus:border-[#282c3f] rounded-xs py-2.5 pl-10 pr-8 text-xs font-medium text-[#282c3f] placeholder-[#9496a2] outline-none transition-all"
              />
              {searchInput && (
                <button
                  onClick={() => {
                    setSearchInput('');
                    dispatch(setFilters({ ...filters, searchQuery: '' }));
                  }}
                  className="absolute right-2 text-[#9496a2] hover:text-[#282c3f] p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Suggestions Dropdown */}
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#eaeaec] shadow-xl z-50 overflow-hidden">
                <div className="p-2.5 text-[10px] font-extrabold uppercase text-[#9496a2] tracking-wider border-b border-[#f5f5f6]">Search Suggestions</div>
                <div className="divide-y divide-[#f5f5f6]">
                  {suggestions.map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSuggestionClick(item)}
                      className="w-full text-left px-4 py-2.5 text-xs text-[#282c3f] hover:bg-[#f5f5f6] hover:text-[#ff3f6c] flex items-center justify-between transition-colors font-medium"
                    >
                      <span>{item}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-[#9496a2]" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Action Icons */}
          <div className="flex items-center space-x-5 sm:space-x-7">
            
            {/* User Profile / Auth */}
            <div className="relative">
              <button
                onClick={() => {
                  if (user) {
                    setShowProfileMenu(!showProfileMenu);
                  } else {
                    onOpenAuth();
                  }
                }}
                className="flex flex-col items-center justify-center group cursor-pointer text-[#282c3f] hover:text-[#ff3f6c] transition-colors"
              >
                <UserIcon className="w-5 h-5 stroke-[1.8]" />
                <span className="text-[10px] font-bold uppercase tracking-tight mt-1">
                  {user ? user.name.split(' ')[0] : 'Profile'}
                </span>
              </button>

              {/* Profile Dropdown */}
              {showProfileMenu && user && (
                <div className="absolute right-0 top-full mt-2 w-60 bg-white border border-[#eaeaec] shadow-2xl p-4 z-50 animate-in fade-in">
                  <div className="pb-3 border-b border-[#eaeaec]">
                    <p className="font-extrabold text-sm text-[#282c3f]">{user.name}</p>
                    <p className="text-xs text-[#696b79] font-medium truncate">{user.email}</p>
                    {user.seller && <p className="text-[10px] text-[#ff905a] font-extrabold mt-1 uppercase tracking-wider">Seller Account</p>}
                  </div>

                  <div className="py-2 space-y-1 text-xs font-bold text-[#282c3f]">
                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        onOpenOrders();
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-[#f5f5f6] flex items-center gap-2.5 transition-colors"
                    >
                      <Package className="w-4 h-4 text-[#ff3f6c]" />
                      <span>My Orders</span>
                    </button>

                    {isAdmin && (
                      <button
                        onClick={() => {
                          setShowProfileMenu(false);
                          onOpenAdmin();
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-amber-50 text-amber-900 font-bold flex items-center gap-2.5 transition-colors"
                      >
                        <ShieldCheck className="w-4 h-4 text-amber-600" />
                        <span>Admin Dashboard</span>
                      </button>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#eaeaec]">
                    <button
                      onClick={() => {
                        onLogout();
                        setShowProfileMenu(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-rose-50 text-[#ff3f6c] font-bold flex items-center gap-2.5 transition-colors text-xs"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Wishlist Icon */}
            <button
              onClick={openWishlist}
              className="flex flex-col items-center justify-center relative group cursor-pointer text-[#282c3f] hover:text-[#ff3f6c] transition-colors"
            >
              <Heart className="w-5 h-5 stroke-[1.8]" />
              <span className="text-[10px] font-bold uppercase tracking-tight mt-1">Wishlist</span>
              {wishlistCount > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-[#ff3f6c] text-white text-[10px] font-extrabold w-4 h-4 rounded-full flex items-center justify-center">
                  {wishlistCount}
                </span>
              )}
            </button>

            {/* Shopping Bag Icon */}
            <button
              onClick={onOpenCart}
              className="flex flex-col items-center justify-center relative group cursor-pointer text-[#282c3f] hover:text-[#ff3f6c] transition-colors"
            >
              <ShoppingBag className="w-5 h-5 stroke-[1.8]" />
              <span className="text-[10px] font-bold uppercase tracking-tight mt-1">Bag</span>
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-[#ff3f6c] text-white text-[10px] font-extrabold w-4 h-4 rounded-full flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </button>

          </div>

        </div>
      </div>
    </header>
  );
};
