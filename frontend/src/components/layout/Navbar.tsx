import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Search,
  Heart,
  ShoppingBag,
  User as UserIcon,
  X,
  ChevronRight,
  LogOut,
  ShieldCheck,
  Package,
} from 'lucide-react';
import { Category, FilterState } from '@/types';
import { CATEGORIES } from '@/constants/catalog';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { resetFilters, setFilters } from '@/store/slices/filterSlice';
import { setIsCartOpen } from '@/store/slices/uiSlice';
import { isSellerRole, sessionEnded, setIsAuthOpen } from '@/store/slices/authSlice';
import { useCart, useWishlist } from '@/hooks/useShopActions';
import { useSuggestQuery } from '@/api/productsApi';
import { useLogoutMutation } from '@/api/authApi';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { formatPrice } from '@/utils/format';
import { Avatar } from '@/components/ui/Avatar';
import { useAuthGate } from '@/hooks/useAuthGate';

const SEARCH_DEBOUNCE_MS = 300;

/** Mega-menu shortcuts map to real filter combinations instead of dead links. */
const MEGA_MENU_LINKS: {
  heading: string;
  accent?: boolean;
  links: { label: string; filters: Partial<FilterState> }[];
}[] = [
  {
    heading: 'Top Picks',
    accent: true,
    links: [
      { label: 'Trending Collection', filters: { sortBy: 'popularity' } },
      { label: 'New Arrivals', filters: { sortBy: 'newest' } },
      { label: 'Top Rated', filters: { sortBy: 'rating', minRating: 4 } },
    ],
  },
  {
    heading: 'Discounts',
    links: [
      { label: '50% Off & Above', filters: { discountMin: 50 } },
      { label: 'Under ₹999', filters: { maxPrice: 999 } },
      { label: 'Biggest Discounts', filters: { sortBy: 'discount' } },
    ],
  },
];

export const Navbar: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { user, requireAuth } = useAuthGate();
  const isSeller = isSellerRole(user);
  const [logoutRequest] = useLogoutMutation();

  const storeSearch = useAppSelector(state => state.filter.filters.search);
  const activeCategory = useAppSelector(state => state.filter.filters.category);
  const wishlistCount = useWishlist().data?.productIds.length ?? 0;
  // Lines count, including unavailable ones, so the badge matches what the bag shows.
  const cartCount = useCart().data?.items.reduce((n, i) => n + i.quantity, 0) ?? 0;

  const [searchInput, setSearchInput] = useState(storeSearch);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeMegaCategory, setActiveMegaCategory] = useState<Category | null>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Suggestions come from the API (debounced; RTK Query caches repeated prefixes).
  const suggestTerm = useDebouncedValue(searchInput.trim(), 200);
  const { data: suggestions } = useSuggestQuery(suggestTerm, { skip: suggestTerm.length < 2 });
  const hasSuggestions = !!suggestions && (suggestions.terms.length > 0 || suggestions.products.length > 0);

  // Keep the input in sync when search is changed elsewhere (e.g. "Clear all").
  // Adjusting state during render is React's recommended alternative to a syncing effect.
  const [prevStoreSearch, setPrevStoreSearch] = useState(storeSearch);
  if (storeSearch !== prevStoreSearch) {
    setPrevStoreSearch(storeSearch);
    setSearchInput(storeSearch);
  }

  // Debounced search: the store only updates 300ms after the user stops typing.
  // We dispatch a partial update, so there's no stale `filters` closure to overwrite newer changes.
  useEffect(() => {
    if (searchInput === storeSearch) return;
    const timer = setTimeout(() => dispatch(setFilters({ search: searchInput })), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, storeSearch, dispatch]);

  // Close dropdowns on outside click.
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setShowSuggestions(false);
      if (profileRef.current && !profileRef.current.contains(target)) setShowProfileMenu(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const goHomeWith = (filters: Partial<FilterState>) => {
    dispatch(setFilters(filters));
    setActiveMegaCategory(null);
    navigate('/');
  };

  const commitSearch = (term: string) => {
    setSearchInput(term);
    setShowSuggestions(false);
    goHomeWith({ search: term });
  };

  const handleLogout = async () => {
    // Revoke the refresh token server-side. Clear local state even if the network call fails.
    await logoutRequest().catch(() => undefined);
    setShowProfileMenu(false);
    // Leave any protected page FIRST: if the session ended while still on /orders or /profile, the route
    // guard would treat it as a signed-out visit and pop the login modal.
    navigate('/');
    dispatch(sessionEnded());
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#eaeaec] shadow-xs font-sans h-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full">
        <div className="flex items-center justify-between h-full">
          {/* Logo & Brand */}
          <div className="flex items-center gap-8">
            <Link
              to="/"
              onClick={() => dispatch(resetFilters())}
              className="flex items-center gap-2 group text-left cursor-pointer"
            >
              <div className="w-11 h-11 bg-[#d81b55] flex items-center justify-center text-white font-black text-2xl shadow-sm group-hover:scale-105 transition-transform rounded-xs">
                <svg viewBox="0 0 100 100" className="w-7 h-7 fill-white" aria-hidden="true">
                  <path d="M50 0 L100 50 L50 100 L0 50 Z" />
                </svg>
              </div>
              {/* On phones the wordmark is hidden, so screen readers get a text alternative instead. */}
              <span className="sr-only sm:hidden">MYNTRA home</span>
              <div className="hidden sm:block">
                <span className="text-xl font-black tracking-tight text-[#282c3f] block leading-none font-editorial italic">
                  MYNTRA{' '}
                </span>
                <span className="text-[9px] font-extrabold text-[#d81b55] tracking-widest uppercase">
                  Editorial Collective
                </span>
              </div>
            </Link>

            {/* Mega Menu Navigation */}
            <nav
              aria-label="Categories"
              className="hidden lg:flex items-center space-x-1 text-xs font-bold uppercase tracking-wider text-[#282c3f]"
            >
              {CATEGORIES.map(cat => (
                <div
                  key={cat}
                  className="relative h-20 flex items-center group px-3"
                  onMouseEnter={() => setActiveMegaCategory(cat)}
                  onMouseLeave={() => setActiveMegaCategory(null)}
                >
                  <button
                    onClick={() => goHomeWith({ category: cat })}
                    aria-current={activeCategory === cat ? 'page' : undefined}
                    className={`hover:text-[#d81b55] transition-colors py-7 border-b-[3px] font-semibold text-[13px] tracking-wide relative cursor-pointer ${
                      activeCategory === cat
                        ? 'border-[#d81b55] text-[#d81b55]'
                        : 'border-transparent text-[#282c3f]'
                    }`}
                  >
                    {cat}
                    {cat === 'Women' && (
                      <span className="absolute top-3 -right-3 text-[9px] font-extrabold text-[#c2410c] tracking-normal uppercase">
                        NEW
                      </span>
                    )}
                  </button>

                  {activeMegaCategory === cat && (
                    <div className="absolute top-full left-0 w-80 bg-white shadow-xl border border-[#eaeaec] p-5 grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2 duration-150 z-50">
                      {MEGA_MENU_LINKS.map(group => (
                        <div key={group.heading}>
                          <h4
                            className={`text-[11px] font-extrabold uppercase mb-2 border-b border-[#eaeaec] pb-1 ${
                              group.accent ? 'text-[#d81b55]' : 'text-[#282c3f]'
                            }`}
                          >
                            {group.heading}
                          </h4>
                          <ul className="space-y-1.5 text-[#696b79] font-medium normal-case text-xs">
                            {group.links.map(link => (
                              <li key={link.label}>
                                <button
                                  className="hover:text-[#d81b55] cursor-pointer text-left"
                                  onClick={() => goHomeWith({ ...link.filters, category: cat })}
                                >
                                  {link.label}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </nav>
          </div>

          {/* Search Bar with Suggestions */}
          <div className="flex-1 max-w-md mx-4 relative" ref={searchRef}>
            <form
              role="search"
              onSubmit={e => {
                e.preventDefault();
                commitSearch(searchInput);
              }}
              className="relative flex items-center"
            >
              <Search
                className="absolute left-3 w-4 h-4 text-[#696b79] pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search products"
                value={searchInput}
                onChange={e => {
                  setSearchInput(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                placeholder="Search for products, brands and more"
                className="w-full bg-[#f5f5f6] border border-transparent focus:bg-white focus:border-[#282c3f] rounded-xs py-2.5 pl-10 pr-8 text-xs font-medium text-[#282c3f] placeholder-[#9496a2] outline-none transition-all [&::-webkit-search-cancel-button]:hidden"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => commitSearch('')}
                  className="absolute right-2 text-[#696b79] hover:text-[#282c3f] p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {showSuggestions && hasSuggestions && suggestions && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#eaeaec] shadow-xl z-50 overflow-hidden">
                {suggestions.terms.length > 0 && (
                  <>
                    <div className="p-2.5 text-[10px] font-extrabold uppercase text-[#696b79] tracking-wider border-b border-[#f5f5f6]">
                      Search for
                    </div>
                    <ul className="divide-y divide-[#f5f5f6]">
                      {suggestions.terms.map(term => (
                        <li key={term}>
                          <button
                            onClick={() => commitSearch(term)}
                            className="w-full text-left px-4 py-2.5 text-xs text-[#282c3f] hover:bg-[#f5f5f6] hover:text-[#d81b55] flex items-center justify-between transition-colors font-medium"
                          >
                            <span>{term}</span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#696b79]" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {suggestions.products.length > 0 && (
                  <>
                    <div className="p-2.5 text-[10px] font-extrabold uppercase text-[#696b79] tracking-wider border-y border-[#f5f5f6]">
                      Products
                    </div>
                    <ul className="divide-y divide-[#f5f5f6]">
                      {suggestions.products.map(p => (
                        <li key={p.id}>
                          <Link
                            to={`/product/${p.slug}`}
                            onClick={() => setShowSuggestions(false)}
                            className="px-4 py-2 flex items-center gap-3 hover:bg-[#f5f5f6] transition-colors"
                          >
                            {p.image && (
                              <img
                                src={p.image}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-8 h-10 object-cover object-top bg-[#f5f5f6] shrink-0"
                              />
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="block text-[10px] font-extrabold uppercase text-[#282c3f]">
                                {p.brand}
                              </span>
                              <span className="block text-xs text-[#696b79] truncate">{p.title}</span>
                            </span>
                            <span className="text-xs font-bold text-[#282c3f] shrink-0">
                              {formatPrice(p.price)}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Action Icons */}
          <div className="flex items-center space-x-5 sm:space-x-7">
            {/* User Profile / Auth */}
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => (user ? setShowProfileMenu(open => !open) : dispatch(setIsAuthOpen(true)))}
                aria-haspopup={user ? 'menu' : undefined}
                aria-expanded={user ? showProfileMenu : undefined}
                className="flex flex-col items-center justify-center group cursor-pointer text-[#282c3f] hover:text-[#d81b55] transition-colors"
              >
                {user ? (
                  <Avatar name={user.name} src={user.avatarUrl} size={22} />
                ) : (
                  <UserIcon className="w-5 h-5 stroke-[1.8]" aria-hidden="true" />
                )}
                <span className="text-[10px] font-bold uppercase tracking-tight mt-1">
                  {user ? user.name.split(' ')[0] : 'Profile'}
                </span>
              </button>

              {showProfileMenu && user && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-60 bg-white border border-[#eaeaec] shadow-2xl p-4 z-50 animate-in fade-in"
                >
                  <div className="pb-3 border-b border-[#eaeaec]">
                    <p className="font-extrabold text-sm text-[#282c3f]">{user.name}</p>
                    <p className="text-xs text-[#696b79] font-medium truncate">{user.email}</p>
                    {isSeller && (
                      <p className="text-[10px] text-[#d81b55] font-extrabold mt-1 uppercase tracking-wider">
                        {user.role === 'admin' ? 'Admin Account' : 'Seller Account'}
                      </p>
                    )}
                  </div>

                  <div className="py-2 space-y-1 text-xs font-bold text-[#282c3f]">
                    <Link
                      role="menuitem"
                      to="/profile"
                      onClick={() => setShowProfileMenu(false)}
                      className="w-full text-left px-3 py-2 hover:bg-[#f5f5f6] flex items-center gap-2.5 transition-colors"
                    >
                      <UserIcon className="w-4 h-4 text-[#d81b55]" aria-hidden="true" />
                      <span>My Profile</span>
                    </Link>
                    <Link
                      role="menuitem"
                      to="/orders"
                      onClick={() => setShowProfileMenu(false)}
                      className="w-full text-left px-3 py-2 hover:bg-[#f5f5f6] flex items-center gap-2.5 transition-colors"
                    >
                      <Package className="w-4 h-4 text-[#d81b55]" aria-hidden="true" />
                      <span>My Orders</span>
                    </Link>

                    {isSeller && (
                      <Link
                        role="menuitem"
                        to="/admin"
                        onClick={() => setShowProfileMenu(false)}
                        className="w-full text-left px-3 py-2 hover:bg-[#f5f5f6] flex items-center gap-2.5 transition-colors"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#d81b55]" aria-hidden="true" />
                        <span>{user.role === 'admin' ? 'Admin Dashboard' : 'Seller Dashboard'}</span>
                      </Link>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#eaeaec]">
                    <button
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full text-left px-3 py-2 hover:bg-rose-50 text-[#d81b55] font-bold flex items-center gap-2.5 transition-colors text-xs"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Wishlist Icon */}
            <button
              onClick={() => requireAuth(() => navigate('/wishlist'))}
              aria-label={`Wishlist, ${wishlistCount} items`}
              className="flex flex-col items-center justify-center relative group cursor-pointer text-[#282c3f] hover:text-[#d81b55] transition-colors"
            >
              <Heart className="w-5 h-5 stroke-[1.8]" aria-hidden="true" />
              <span className="text-[10px] font-bold uppercase tracking-tight mt-1">Wishlist</span>
              {wishlistCount > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-[#d81b55] text-white text-[10px] font-extrabold w-4 h-4 rounded-full flex items-center justify-center">
                  {wishlistCount}
                </span>
              )}
            </button>

            {/* Shopping Bag Icon */}
            <button
              onClick={() => requireAuth(() => dispatch(setIsCartOpen(true)))}
              aria-label={`Shopping bag, ${cartCount} items`}
              className="flex flex-col items-center justify-center relative group cursor-pointer text-[#282c3f] hover:text-[#d81b55] transition-colors"
            >
              <ShoppingBag className="w-5 h-5 stroke-[1.8]" aria-hidden="true" />
              <span className="text-[10px] font-bold uppercase tracking-tight mt-1">Bag</span>
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-[#d81b55] text-white text-[10px] font-extrabold w-4 h-4 rounded-full flex items-center justify-center">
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
