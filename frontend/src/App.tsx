import React, { useState, useMemo, useEffect } from 'react';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { HeroBanner } from './components/home/HeroBanner';
import { ProductFilterSidebar } from './components/product/ProductFilterSidebar';
import { ProductGrid } from './components/product/ProductGrid';
import { ProductDetailModal } from './components/product/ProductDetailModal';
import { CartDrawer } from './components/cart/CartDrawer';
import { CheckoutModal } from './components/checkout/CheckoutModal';
import { WishlistModal } from './components/wishlist/WishlistModal';
import { OrderHistoryView } from './components/orders/OrderHistoryView';
import { AuthModal } from './components/auth/AuthModal';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { useAppSelector, useAppDispatch } from './store/hooks';
import { setWishlist, setIsWishlistOpen } from './store/slices/wishlistSlice';
import { setProducts, setSelectedProductPDP } from './store/slices/productSlice';
import { filterProducts, setFilters } from './store/slices/filterSlice';
import { setUser } from './store/slices/authSlice';

import mockUsers from './data/mockUsers'; // Import mock users
import { Product, CartItem, User, Order } from './types';
import { CheckCircle2 } from 'lucide-react';
import { INITIAL_PRODUCTS } from './data/mockProducts';

export default function App() {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  // State from Redux Store
  const products = useAppSelector(state => state.product.products);
  const user = useAppSelector(state => state.auth.user);
  const filteredProducts = useAppSelector(filterProducts);
  const filters = useAppSelector(state => state.filter.filters);
  const selectedProductPDP = useAppSelector(state => state.product.selectedProductPDP);

   const dispatch = useAppDispatch();

  useEffect(() => {
    dispatch(setProducts(INITIAL_PRODUCTS));
  }, [dispatch]);

  const [isCartOpen, setIsCartOpen] = useState(false);
  // const [selectedProductPDP, setSelectedProductPDP] = useState<Product | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isOrdersOpen, setIsOrdersOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [successOrderBanner, setSuccessOrderBanner] = useState<Order | null>(null);

  // Price Summary
  const priceSummary = useMemo(() => {
    const totalMRP = cartItems.reduce(
      (sum, item) => sum + (item.product.originalPrice || item.product.price) * item.quantity,
      0
    );
    const currentPrice = cartItems.reduce(
      (sum, item) => sum + item.product.price * item.quantity,
      0
    );
    const discountOnMRP = totalMRP - currentPrice;
    const couponDiscount = currentPrice > 1999 ? 200 : 0;
    const deliveryFee = currentPrice > 999 || cartItems.length === 0 ? 0 : 99;
    const totalAmount = Math.max(0, currentPrice - couponDiscount + deliveryFee);
    const itemCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

    return {
      totalMRP,
      discountOnMRP,
      couponDiscount,
      deliveryFee,
      totalAmount,
      itemCount,
    };
  }, [cartItems]);

  // --- Authentication & User Data Handlers ---
  const handleLogin = (loggedInUser: User) => {
    const userFromDb = mockUsers.find(u => u.id === loggedInUser.id);
    if (!userFromDb) return;

    dispatch(setUser(userFromDb));
    // Load user-specific data into app state
    dispatch(setWishlist(userFromDb.wishlistIds || []));
    setCartItems(userFromDb.cartItems || []);
    setOrders(userFromDb.orders || []);
  };

  const handleLogout = () => {
    dispatch(setUser(null));
    // Clear all user-specific data
    dispatch(setWishlist([]));
    setCartItems([]);
    setOrders([]);
    // Close any modals that require a user
    setIsAdminOpen(false);
    setIsCheckoutOpen(false);
    setIsOrdersOpen(false);
    dispatch(setIsWishlistOpen(false));
  };

  const handleAddToCart = (product: Product, size: string) => {
    if (!user) {
      setIsAuthOpen(true);
      return;
    }

    let newCartItems: CartItem[];
    const existingIndex = cartItems.findIndex(item => item.productId === product.id && item.size === size);

    if (existingIndex > -1) {
      newCartItems = cartItems.map((item, index) =>
        index === existingIndex ? { ...item, quantity: item.quantity + 1 } : item
      );
    } else {
      const newItem: CartItem = { id: `cart-${Date.now()}`, productId: product.id, product, size, quantity: 1, userId: user.id };
      newCartItems = [...cartItems, newItem];
    }

    setCartItems(newCartItems);
  };

  const handleUpdateCartQty = (id: string, qty: number) => {
    if (qty <= 0) {
      handleRemoveFromCart(id);
      return;
    } else {
      const newCartItems = cartItems.map(item => (item.id === id ? { ...item, quantity: qty } : item));
      setCartItems(newCartItems);
    }
  };

  const handleRemoveFromCart = (id: string) => {
    const newCartItems = cartItems.filter(item => item.id !== id);
    setCartItems(newCartItems);
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  const handleOrderSuccess = (order: Order) => {
    setOrders(prev => [order, ...prev]);
    setSuccessOrderBanner(order);
    setIsOrdersOpen(true);
  };

  // Admin Product Actions
  const handleAddProduct = (newP: Partial<Product>) => {
    const created: Product = {
      id: `prod-${Date.now()}`,
      title: newP.title || 'New Item',
      brand: newP.brand || 'Generic',
      price: newP.price || 999,
      originalPrice: newP.originalPrice || 1999,
      discountPercentage: newP.discountPercentage || 50,
      description: newP.description || 'Modern stylish product',
      category: newP.category || 'Men',
      images: newP.images && newP.images.length > 0 ? newP.images : [INITIAL_PRODUCTS[0].images[0]],
      sizes: newP.sizes || ['S', 'M', 'L', 'XL'],
      stock: 50,
      rating: 4.5,
      ratingsCount: 12,
    };
    dispatch(setProducts([created, ...products])); // Update Redux store
  };

  const handleUpdateProduct = (updatedP: Partial<Product>) => {
    dispatch(setProducts(products.map(p => (p.id === updatedP.id ? ({ ...p, ...updatedP } as Product) : p)))); // Update Redux store
  };

  const handleDeleteProduct = (id: string) => {
    dispatch(setProducts(products.filter(p => p.id !== id))); // Update Redux store
  };

  return (
    <div className="min-h-screen bg-gray-50/50 flex flex-col font-sans antialiased text-gray-900">
      {/* Navbar */}
      <Navbar
        cartCount={priceSummary.itemCount}
        onOpenAuth={() => setIsAuthOpen(true)}
        onOpenOrders={() => setIsOrdersOpen(true)}
        onOpenAdmin={() => setIsAdminOpen(true)}
        onOpenCart={() => setIsCartOpen(true)}
        onLogout={handleLogout}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Order Success Flash Banner */}
        {successOrderBanner && (
          <div className="mb-6 bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-4 rounded-xl shadow-lg flex items-center justify-between animate-in slide-in-from-top-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-200 shrink-0" />
              <div>
                <p className="font-black text-sm uppercase">Order Placed Successfully! (ID: {successOrderBanner.id})</p>
                <p className="text-xs text-emerald-100">Estimated Delivery: {successOrderBanner.estimatedDeliveryDate}</p>
              </div>
            </div>
            <button
              onClick={() => {
                setSuccessOrderBanner(null);
                setIsOrdersOpen(true);
              }}
              className="px-4 py-2 bg-white text-emerald-800 font-extrabold text-xs uppercase rounded-lg shadow hover:bg-emerald-50 cursor-pointer"
            >
              Track Order
            </button>
          </div>
        )}

        {/* Hero Promotional Banner */}
        <HeroBanner onSelectCategory={cat => dispatch(setFilters({ ...filters, category: cat }))} />

        {/* Product Catalog Section */}
        <div className="flex flex-col lg:flex-row gap-6">
          <ProductFilterSidebar
          />
          <ProductGrid
            products={filteredProducts}
            onQuickView={p => dispatch(setSelectedProductPDP(p))}
            onAddToCart={handleAddToCart}
          />
        </div>
      </main>

      {/* Footer */}
      <Footer />

      {/* MODALS & DRAWERS */}
        {selectedProductPDP && <ProductDetailModal
          product={selectedProductPDP}
          onOpenCart={() => setIsCartOpen(true)}
          onAddToCart={handleAddToCart}
        />}

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        onProceedToCheckout={() => {
          if (!user) {
            setIsAuthOpen(true);
            return;
          }
          setIsCartOpen(false);
          setIsCheckoutOpen(true);
        }}
        cartItems={cartItems}
        onUpdateQuantity={handleUpdateCartQty}
        onRemoveFromCart={handleRemoveFromCart}
        priceSummary={priceSummary}
      />

      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        onOrderSuccess={handleOrderSuccess}
        cartItems={cartItems}
        priceSummary={priceSummary}
        user={user}
        onClearCart={handleClearCart}
      />

      <WishlistModal
        onAddToCart={handleAddToCart}
      />

      <OrderHistoryView
        isOpen={isOrdersOpen}
        onClose={() => setIsOrdersOpen(false)}
        orders={orders}
      />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onLogin={handleLogin}
      />

      <AdminDashboard
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        products={products}
        onAddProduct={handleAddProduct}
        onUpdateProduct={handleUpdateProduct}
        onDeleteProduct={handleDeleteProduct}
      />
    </div>
  );
}
