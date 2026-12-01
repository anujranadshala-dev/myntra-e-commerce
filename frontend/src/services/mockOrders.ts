import { Address, CartItem, Order, PaymentDetails, PriceSummary } from '@/types';

/**
 * Builds an order on the client for the mock flow.
 * Phase 3 replaces this with `POST /api/orders`: the server re-prices the cart, decrements stock
 * in a MongoDB transaction, and verifies the Razorpay payment signature.
 */
export function buildMockOrder(params: {
  userId: string;
  items: CartItem[];
  address: Address;
  paymentMethod: PaymentDetails['method'];
  summary: PriceSummary;
}): Order {
  const { userId, items, address, paymentMethod, summary } = params;
  const now = new Date();
  const eta = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const shortId = crypto.randomUUID().slice(0, 8).toUpperCase();

  return {
    id: `ORD-${shortId}`,
    userId,
    items: items.map(item => ({
      productId: item.productId,
      title: item.product.title,
      brand: item.product.brand,
      image: item.product.images[0],
      price: item.product.price,
      originalPrice: item.product.originalPrice || item.product.price,
      size: item.size,
      quantity: item.quantity,
    })),
    shippingAddress: address,
    paymentDetails: {
      paymentId: `PAY-${shortId}`,
      method: paymentMethod,
      status: paymentMethod === 'COD' ? 'Pending' : 'Success',
    },
    orderStatus: 'Placed',
    statusHistory: [{ status: 'Placed', timestamp: now.toISOString(), note: 'Order confirmed by buyer.' }],
    totalMRP: summary.totalMRP,
    discountOnMRP: summary.discountOnMRP,
    couponDiscount: summary.couponDiscount,
    deliveryFee: summary.deliveryFee,
    totalAmount: summary.totalAmount,
    // Store ISO dates; format only at render time.
    estimatedDeliveryDate: eta.toISOString(),
    createdAt: now.toISOString(),
  };
}
