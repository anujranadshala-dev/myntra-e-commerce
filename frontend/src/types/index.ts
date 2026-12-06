export interface Address {
  id: string;
  name: string;
  mobile: string;
  pincode: string;
  address: string;
  locality: string;
  city: string;
  state: string;
  isDefault?: boolean;
  type: 'Home' | 'Office' | 'Other';
}

export type Role = 'user' | 'seller' | 'admin';

/** Mirrors the API's User resource (GET /auth/me). */
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  addresses: Address[];
  mobile?: string;
  /** Versioned URL of the profile photo (cache-safe). */
  avatarUrl?: string;
  /** False for accounts created with Google that never set a password. */
  hasPassword?: boolean;
  /** "Continue with Google" is linked to this account. */
  googleLinked?: boolean;
  createdAt?: string;
}

export type Category = 'Men' | 'Women' | 'Kids' | 'Home & Living' | 'Beauty' | 'Footwear';

/** Mirrors the API's Product resource. */
export interface Product {
  id: string;
  slug: string;
  title: string;
  brand: string;
  description: string;
  category: Category;
  gender?: 'Men' | 'Women' | 'Unisex' | 'Kids';
  subCategory?: string;
  images: string[];
  price: number;
  originalPrice: number;
  discountPercentage: number;
  sizes: string[];
  stock: number;
  rating: number;
  ratingsCount: number;
  isNewArrival?: boolean;
  isTrending?: boolean;
  tags?: string[];
  specifications?: Record<string, string>;
  sellerId?: string;
  createdAt?: string;
}

/** Body for POST/PATCH /products. Derived fields (discount, slug, rating) are computed server-side. */
export type ProductInput = Pick<
  Product,
  'title' | 'brand' | 'category' | 'images' | 'price' | 'originalPrice'
> &
  Partial<Pick<Product, 'description' | 'gender' | 'subCategory' | 'sizes' | 'stock' | 'tags'>>;

// ---------- Cart (GET /cart) ----------
export type CartLineIssue = 'UNAVAILABLE' | 'OUT_OF_STOCK' | 'INSUFFICIENT_STOCK' | 'SIZE_UNAVAILABLE';

export interface CartProduct {
  id: string;
  slug: string;
  title: string;
  brand: string;
  image: string;
  price: number;
  originalPrice: number;
  discountPercentage: number;
  sizes: string[];
  stock: number;
}

export interface CartLine {
  id: string;
  productId: string;
  size: string;
  quantity: number;
  /** null when the product was removed from the catalogue. */
  product: CartProduct | null;
  issue: CartLineIssue | null;
}

/** Computed by the server. The client never calculates money. */
export interface PriceSummary {
  itemCount: number;
  totalMRP: number;
  discountOnMRP: number;
  subtotal: number;
  couponCode: string | null;
  couponDiscount: number;
  couponMessage: string | null;
  deliveryFee: number;
  totalAmount: number;
}

export interface Cart {
  items: CartLine[];
  summary: PriceSummary;
  checkoutReady: boolean;
}

export interface Wishlist {
  productIds: string[];
  products: Product[];
}

// ---------- Orders (GET /orders) ----------
export type OrderStatus =
  'PENDING_PAYMENT' | 'PLACED' | 'PROCESSING' | 'SHIPPED' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED';
export type PaymentMethod = 'COD' | 'RAZORPAY';
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'REFUND_PENDING' | 'REFUNDED';

export interface OrderItem {
  productId: string;
  title: string;
  brand: string;
  slug?: string;
  image?: string;
  size: string;
  price: number;
  originalPrice: number;
  quantity: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  items: OrderItem[];
  shippingAddress: Omit<Address, 'id' | 'isDefault'>;
  pricing: Omit<PriceSummary, 'itemCount' | 'couponMessage'>;
  payment: {
    method: PaymentMethod;
    status: PaymentStatus;
    provider?: string;
    providerOrderId?: string;
    paymentId?: string;
    paidAt?: string;
    refundedAt?: string;
    refundReference?: string;
  };
  status: OrderStatus;
  statusHistory: { status: OrderStatus; at: string; note?: string }[];
  paymentExpiresAt?: string;
  estimatedDeliveryDate: string;
  createdAt: string;
}

/** GET /seller/orders: an order trimmed to one seller's line items. No buyer phone or street address. */
export interface SellerOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  payment: { method: PaymentMethod; status: PaymentStatus };
  shipTo: { name?: string; city?: string; state?: string; pincode?: string };
  items: Pick<
    OrderItem,
    'productId' | 'title' | 'brand' | 'slug' | 'image' | 'size' | 'price' | 'quantity'
  >[];
  sellerTotal: number;
  createdAt: string;
}

/** GET /admin/orders/:id: the full order plus its buyer (null if the account was deleted). */
export interface AdminOrder extends Order {
  buyer: { id: string; name: string; email: string; mobile?: string; isBlocked: boolean } | null;
}

/** GET /admin/users */
export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  mobile?: string;
  avatarUrl?: string;
  googleLinked?: boolean;
  isBlocked: boolean;
  blockedAt?: string;
  lastLoginAt?: string;
  createdAt: string;
  /** orders placed, money spent on real sales, live products (sellers) */
  stats: { orders: number; spent: number; products: number };
}

export interface AdminUserDetail extends AdminUser {
  recentOrders: {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    totalAmount: number;
    units: number;
    createdAt: string;
  }[];
}

/** Returned when an online order is awaiting payment: everything the gateway checkout needs. */
export interface PaymentInstructions {
  provider: 'razorpay' | 'mock';
  keyId: string;
  providerOrderId: string;
  amountPaise: number;
  currency: 'INR';
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type SortOption =
  'relevance' | 'popularity' | 'newest' | 'price-low-high' | 'price-high-low' | 'discount' | 'rating';

export interface FilterState {
  search: string;
  category: Category | 'All';
  gender: 'Men' | 'Women' | 'Unisex' | 'Kids' | 'All';
  brands: string[];
  maxPrice: number;
  discountMin: number;
  minRating: number;
  sortBy: SortOption;
}

/** GET /coupons */
export interface Coupon {
  code: string;
  description: string;
  type: 'flat' | 'percent';
  value: number;
  minOrderValue: number;
  maxDiscount?: number;
}

// ---------- Search & analytics ----------
export interface Suggestions {
  terms: string[];
  products: { id: string; slug: string; title: string; brand: string; price: number; image?: string }[];
}

export interface Kpis {
  orders: number;
  cancelledOrders: number;
  cancellationRate: number;
  /** Value of non-cancelled orders. */
  gmv: number;
  /** Money collected (payment PAID). */
  revenue: number;
  unitsSold: number;
  avgOrderValue: number;
}

export interface AnalyticsOverview {
  scope: 'store' | 'seller';
  range: { from: string; to: string; timezone: string };
  kpis: Kpis & { newCustomers: number | null };
  previousKpis: Kpis;
  salesByDay: { date: string; gmv: number; orders: number }[];
  ordersByStatus: { status: OrderStatus; count: number }[];
  paymentMethods: { method: PaymentMethod; orders: number; gmv: number }[];
  topProducts: {
    productId: string;
    title: string;
    brand: string;
    image?: string;
    slug?: string;
    unitsSold: number;
    revenue: number;
  }[];
  topBrands: { brand: string; unitsSold: number; revenue: number }[];
  lowStock: { id: string; title: string; brand: string; slug: string; stock: number; image?: string }[];
}
