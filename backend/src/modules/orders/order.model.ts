import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { jsonTransform } from '../../lib/serialize.js';

export const ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'PLACED',
  'PROCESSING',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ['COD', 'RAZORPAY'] as const;
/** REFUND_PENDING: a paid order was cancelled. REFUNDED: an admin recorded that the money went back. */
export const PAYMENT_STATUSES = [
  'PENDING',
  'PAID',
  'FAILED',
  'CANCELLED',
  'REFUND_PENDING',
  'REFUNDED',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/**
 * Allowed status transitions: a small state machine, enforced server-side.
 * e.g. a DELIVERED order can't go back to SHIPPED, and a SHIPPED order can no longer be cancelled.
 */
export const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_PAYMENT: ['PLACED', 'CANCELLED'],
  PLACED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};
export const CANCELLABLE: readonly OrderStatus[] = ['PENDING_PAYMENT', 'PLACED', 'PROCESSING'];

/**
 * Line items and the address are SNAPSHOTS: copies taken at purchase time.
 * If the product's price or title changes later, or the user edits/deletes the address,
 * the order still shows what was actually bought and where it was shipped.
 */
const orderItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'User' },
    title: { type: String, required: true },
    brand: { type: String, required: true },
    slug: { type: String },
    image: { type: String },
    size: { type: String, required: true },
    price: { type: Number, required: true },
    originalPrice: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const addressSnapshotSchema = new Schema(
  {
    name: String,
    mobile: String,
    pincode: String,
    address: String,
    locality: String,
    city: String,
    state: String,
    type: String,
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    items: { type: [orderItemSchema], required: true },
    shippingAddress: { type: addressSnapshotSchema, required: true },
    pricing: {
      totalMRP: { type: Number, required: true },
      discountOnMRP: { type: Number, required: true },
      subtotal: { type: Number, required: true },
      couponCode: { type: String, default: null },
      couponDiscount: { type: Number, default: 0 },
      deliveryFee: { type: Number, default: 0 },
      totalAmount: { type: Number, required: true },
    },
    payment: {
      method: { type: String, enum: PAYMENT_METHODS, required: true },
      status: { type: String, enum: PAYMENT_STATUSES, required: true },
      provider: { type: String },
      providerOrderId: { type: String },
      paymentId: { type: String },
      paidAt: { type: Date },
      refundedAt: { type: Date },
      /** e.g. the gateway's refund id, or a note. */
      refundReference: { type: String },
    },
    status: { type: String, enum: ORDER_STATUSES, required: true },
    statusHistory: {
      type: [{ _id: false, status: { type: String, enum: ORDER_STATUSES }, at: Date, note: String }],
      default: [],
    },
    /** Unpaid online orders release their stock after this time (see order.expiry.ts). */
    paymentExpiresAt: { type: Date },
    estimatedDeliveryDate: { type: Date },
    /** Client-generated key. A retried "Place order" request returns the original order instead of creating a duplicate. */
    idempotencyKey: { type: String },
  },
  { timestamps: true, toJSON: jsonTransform },
);

// "My orders", newest first.
orderSchema.index({ userId: 1, createdAt: -1 });
// Analytics and trending: date-range scans across all statuses.
orderSchema.index({ createdAt: -1 });
// Seller analytics: multikey index on the line-item seller snapshot + date range.
orderSchema.index({ 'items.sellerId': 1, createdAt: -1 });
// Admin order list filtered by status.
orderSchema.index({ status: 1, createdAt: -1 });
// Refund queue: only orders still waiting for a refund are in this index, so it stays tiny.
orderSchema.index(
  { createdAt: -1 },
  { partialFilterExpression: { 'payment.status': 'REFUND_PENDING' }, name: 'refunds_due' },
);
// Webhook and payment verification look orders up by the gateway's order id.
orderSchema.index(
  { 'payment.providerOrderId': 1 },
  { unique: true, partialFilterExpression: { 'payment.providerOrderId': { $type: 'string' } } },
);
// Idempotency: at most one order per (user, key). Partial, so orders without a key don't collide.
orderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);
// The expiry sweeper only scans pending orders. A partial index keeps that index tiny.
orderSchema.index(
  { paymentExpiresAt: 1 },
  { partialFilterExpression: { status: 'PENDING_PAYMENT' }, name: 'pending_payment_expiry' },
);

export type OrderAttrs = InferSchemaType<typeof orderSchema>;
export type OrderDocument = HydratedDocument<OrderAttrs>;
export const Order = model('Order', orderSchema);
