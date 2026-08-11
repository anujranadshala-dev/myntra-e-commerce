import { User } from '../types';
import { INITIAL_PRODUCTS } from './mockProducts';

const mockUsers: User[] = [{
  id: 'user-001',
  name: 'John Doe',
  email: 'john@example.com',
  seller: false,
  token: 'abc123xyz',
  createdAt: '2026-01-01T00:00:00Z',
  addresses: [
    {
      id: 'addr-001',
      name: 'Home',
      mobile: '9876543210',
      pincode: '123456',
      address: '123, Main Street, City, State',
      locality: 'Downtown',
      city: 'City',
      state: 'State',
      isDefault: true,
      type: 'Home'
    }
  ],
  wishlistIds: ['prod-101', 'prod-105'],
  cartItems: [
    {
      id: 'cart-item-123',
      userId: 'user-001',
      productId: 'prod-104',
      product: INITIAL_PRODUCTS.find(p => p.id === 'prod-104')!,
      size: 'L',
      quantity: 1,
    }
  ],
  orders: [
    {
      id: 'order-98765',
      userId: 'user-001',
      items: [
        {
          productId: 'prod-103',
          title: 'Unisex Revolution 6 Running Shoes',
          brand: 'Nike',
          image: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&q=80&w=800',
          price: 2995,
          originalPrice: 3695,
          size: 'UK 9',
          quantity: 1,
        },
      ],
      shippingAddress: {
        id: 'addr-001',
        name: 'Home',
        mobile: '9876543210',
        pincode: '123456',
        address: '123, Main Street, City, State',
        locality: 'Downtown',
        city: 'City',
        state: 'State',
        type: 'Home'
      },
      paymentDetails: {
        paymentId: 'pay_abc123',
        method: 'Razorpay',
        status: 'Success',
      },
      orderStatus: 'Delivered',
      statusHistory: [{ status: 'Delivered', timestamp: '2026-07-15T14:00:00Z' }],
      totalMRP: 3695,
      discountOnMRP: 700,
      couponDiscount: 0,
      deliveryFee: 0,
      totalAmount: 2995,
      estimatedDeliveryDate: '2026-07-15',
      createdAt: '2026-07-10T10:00:00Z',
    },
    {
      id: 'order-98766',
      userId: 'user-001',
      items: [
        {
          productId: 'prod-102',
          title: 'Women Floral Printed A-Line Ethnic Kurta',
          brand: 'Anouk',
          image: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&q=80&w=800',
          price: 999,
          originalPrice: 2499,
          size: 'M',
          quantity: 1,
        },
      ],
      shippingAddress: {
        id: 'addr-001',
        name: 'Home',
        mobile: '9876543210',
        pincode: '123456',
        address: '123, Main Street, City, State',
        locality: 'Downtown',
        city: 'City',
        state: 'State',
        type: 'Home'
      },
      paymentDetails: {
        paymentId: 'pay_def456',
        method: 'Razorpay',
        status: 'Success',
      },
      orderStatus: 'Shipped',
      statusHistory: [
        { status: 'Shipped', timestamp: '2026-08-08T18:00:00Z' },
        { status: 'Processing', timestamp: '2026-08-08T11:00:00Z' },
        { status: 'Placed', timestamp: '2026-08-08T10:30:00Z' }
      ],
      totalMRP: 2499,
      discountOnMRP: 1500,
      couponDiscount: 0,
      deliveryFee: 0,
      totalAmount: 999,
      estimatedDeliveryDate: '2026-08-12',
      createdAt: '2026-08-08T10:30:00Z',
    },
  ],
},
{
  id: 'user-002',
  name: 'John Doe',
  email: 'john@admin.com',
  seller: true,
  token: 'abc123xyz',
  createdAt: '2026-01-01T00:00:00Z',
  addresses: [
    {
      id: 'addr-001',
      name: 'Home',
      mobile: '9876543210',
      pincode: '123456',
      address: '123, Main Street, City, State',
      locality: 'Downtown',
      city: 'City',
      state: 'State',
      isDefault: true,
      type: 'Home'
    }
  ],
  wishlistIds: [],
  cartItems: [],
  orders: [],
}
];

export default mockUsers;