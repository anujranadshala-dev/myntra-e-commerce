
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

export interface User {
  id: string;
  name: string;
  email: string;
  seller: boolean;
  addresses: Address[];
  token?: string;
  createdAt?: string;
  wishlistIds?: string[];
  cartItems?: CartItem[];
  orders?: Order[];
}

export type Category = 'Men' | 'Women' | 'Kids' | 'Home & Living' | 'Beauty' | 'Footwear';

export interface Product {
  id: string;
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
  createdAt?: string;
  userId?: string;
}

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

export interface FilterState {
  category: Category | 'All';
  subCategory: string | 'All';
  brands: string[];
  priceRange: [number, number];
  discountMin: number;
  minRating: number;
  sortBy: 'popularity' | 'price-low-high' | 'price-high-low' | 'newest' | 'discount' | 'relevance' | 'price-low' | 'price-high' | 'rating';
  searchQuery: string;
  search: string;
  gender: string | 'All';
  minPrice: number;
  maxPrice: number;
}
