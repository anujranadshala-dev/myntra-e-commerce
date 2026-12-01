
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
export type ProductInput = Pick<Product, 'title' | 'brand' | 'category' | 'images' | 'price' | 'originalPrice'> &
  Partial<Pick<Product, 'description' | 'gender' | 'subCategory' | 'sizes' | 'stock' | 'tags'>>;

export interface CartItem {
  id: string;
  productId: string;
  product: Product;
  size: string;
  quantity: number;
  userId?: string;
}

export type OrderStatus = 'Placed' | 'Processing' | 'Shipped' | 'Out for Delivery' | 'Delivered' | 'Cancelled';

export interface OrderItem {
  productId: string;
  title: string;
  brand: string;
  image: string;
  price: number;
  originalPrice: number;
  size: string;
  quantity: number;
}

export interface PaymentDetails {
  paymentId: string;
  method: 'Razorpay' | 'Stripe' | 'UPI' | 'COD';
  status: 'Pending' | 'Success' | 'Failed';
  transactionRef?: string;
  userId?: string;
}

export interface Order {
  id: string;
  userId: string;
  items: OrderItem[];
  shippingAddress: Address;
  paymentDetails: PaymentDetails;
  orderStatus: OrderStatus;
  statusHistory: {
    status: OrderStatus;
    timestamp: string;
    note?: string;
  }[];
  totalMRP: number;
  discountOnMRP: number;
  couponDiscount: number;
  deliveryFee: number;
  totalAmount: number;
  estimatedDeliveryDate: string;
  createdAt: string;
}

export type SortOption = 'relevance' | 'popularity' | 'newest' | 'price-low-high' | 'price-high-low' | 'discount' | 'rating';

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

export interface Coupon {
  code: string;
  description: string;
  type: 'flat' | 'percent';
  value: number;
  minOrderValue: number;
  maxDiscount?: number;
}

export interface PriceSummary {
  totalMRP: number;
  discountOnMRP: number;
  couponDiscount: number;
  deliveryFee: number;
  totalAmount: number;
  itemCount: number;
}
