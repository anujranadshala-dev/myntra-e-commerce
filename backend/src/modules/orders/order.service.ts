import { randomBytes } from 'node:crypto';
import mongoose, { Types, isValidObjectId, type ClientSession } from 'mongoose';
import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { escapeRegex } from '../../lib/regex.js';
import { serializeDoc } from '../../lib/serialize.js';
import { withTransaction } from '../../lib/transaction.js';
import { ApiError } from '../../utils/ApiError.js';
import { Cart } from '../cart/cart.model.js';
import { buildCartView, getOrCreateCart } from '../cart/cart.service.js';
import { Product } from '../products/product.model.js';
import { User, type Role } from '../users/user.model.js';
import { onlinePaymentsAvailable, paymentProvider } from '../payments/payment.provider.js';
import {
  CANCELLABLE,
  Order,
  TRANSITIONS,
  type OrderDocument,
  type OrderStatus,
  type PaymentStatus,
} from './order.model.js';

const log = logger.child({ module: 'orders' });

interface Actor {
  userId: string;
  role: Role;
}

export interface PaymentInstructions {
  provider: 'razorpay' | 'mock';
  keyId: string;
  providerOrderId: string;
  amountPaise: number;
  currency: 'INR';
}

const toView = (order: OrderDocument | Record<string, unknown>) =>
  'toJSON' in order && typeof order.toJSON === 'function'
    ? order.toJSON()
    : serializeDoc(order as Record<string, unknown>);

/** Human-friendly and unguessable, e.g. MYN-M5X2K9-4F1A. The unique index guarantees uniqueness. */
const newOrderNumber = () =>
  `MYN-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`;

const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);

function paymentInstructionsFor(order: OrderDocument): PaymentInstructions | null {
  if (order.status !== 'PENDING_PAYMENT' || !order.payment?.providerOrderId) return null;
  return {
    provider: paymentProvider.name,
    keyId: paymentProvider.keyId,
    providerOrderId: order.payment.providerOrderId,
    amountPaise: Math.round(order.pricing!.totalAmount * 100),
    currency: 'INR',
  };
}

// ---------------------------------------------------------------------------------------------
// Stock: the only place inventory is changed. Always inside a transaction.
// ---------------------------------------------------------------------------------------------

/** Sums quantities per product (two sizes of one product draw from the same stock). */
function quantitiesByProduct(items: { productId: Types.ObjectId | string; quantity: number }[]) {
  const totals = new Map<string, number>();
  for (const i of items)
    totals.set(i.productId.toString(), (totals.get(i.productId.toString()) ?? 0) + i.quantity);
  return totals;
}

/**
 * Conditional decrement: `stock >= qty` is part of the *filter*, so check-and-decrement is one atomic operation.
 * There's no "read stock, then write" window that two buyers could both pass through.
 */
async function reserveStock(
  items: { productId: Types.ObjectId | string; quantity: number; title?: string }[],
  session: ClientSession,
) {
  for (const [productId, qty] of quantitiesByProduct(items)) {
    const res = await Product.updateOne(
      { _id: productId, isActive: true, stock: { $gte: qty } },
      { $inc: { stock: -qty } },
      { session },
    );
    if (res.modifiedCount !== 1) {
      const title = items.find(i => i.productId.toString() === productId)?.title ?? 'An item';
      // Throwing aborts the transaction, which rolls back every decrement made so far.
      throw new ApiError(409, 'OUT_OF_STOCK', `${title} just went out of stock`, [
        { path: `items.${productId}`, message: 'Insufficient stock' },
      ]);
    }
  }
}

async function releaseStock(
  items: { productId: Types.ObjectId; quantity: number }[],
  session: ClientSession,
) {
  for (const [productId, qty] of quantitiesByProduct(items)) {
    await Product.updateOne({ _id: productId }, { $inc: { stock: qty } }, { session });
  }
}

// ---------------------------------------------------------------------------------------------
// Checkout
// ---------------------------------------------------------------------------------------------

export interface PlaceOrderInput {
  addressId: string;
  paymentMethod: 'COD' | 'RAZORPAY';
}

export async function placeOrder(userId: string, input: PlaceOrderInput, idempotencyKey?: string) {
  // 1. Idempotency: a retried request (double-click, network retry) returns the original order.
  if (idempotencyKey) {
    const existing = await Order.findOne({ userId, idempotencyKey });
    if (existing)
      return { order: toView(existing), payment: paymentInstructionsFor(existing), replayed: true };
  }

  // 2. Re-price the cart from the database. Nothing price-related is taken from the request.
  const cart = await getOrCreateCart(userId);
  const view = await buildCartView(cart);
  if (view.items.length === 0) throw ApiError.validation([{ path: 'cart', message: 'Your bag is empty' }]);
  if (!view.checkoutReady) {
    throw new ApiError(
      409,
      'OUT_OF_STOCK',
      'Some items in your bag are unavailable. Please review your bag.',
      view.items.filter(i => i.issue).map(i => ({ path: `items.${i.id}`, message: i.issue! })),
    );
  }

  const user = await User.findById(userId).select('addresses');
  const address = isValidObjectId(input.addressId) ? user?.addresses.id(input.addressId) : null;
  if (!address) throw ApiError.validation([{ path: 'body.addressId', message: 'Address not found' }]);

  // 3. One pending online payment per user: retrying checkout releases the previous attempt's reservation.
  const stalePending = await Order.find({ userId, status: 'PENDING_PAYMENT' }).select('_id');
  for (const o of stalePending)
    await cancelOrderInternal(o._id.toString(), 'Superseded by a new checkout attempt');

  const items = view.items.map(i => ({
    productId: new Types.ObjectId(i.productId),
    title: i.product!.title,
    brand: i.product!.brand,
    slug: i.product!.slug,
    image: i.product!.image,
    size: i.size,
    price: i.product!.price,
    originalPrice: i.product!.originalPrice,
    quantity: i.quantity,
  }));
  const sellers = await Product.find({ _id: { $in: items.map(i => i.productId) } })
    .select('sellerId')
    .lean();
  const sellerOf = new Map(sellers.map(p => [p._id.toString(), p.sellerId]));
  const { itemCount: _count, couponMessage: _msg, ...pricing } = view.summary;
  const orderNumber = newOrderNumber();
  const now = new Date();
  const isOnline = input.paymentMethod === 'RAZORPAY';
  if (isOnline && !onlinePaymentsAvailable()) {
    // Refuse up front rather than create an order nobody can pay for.
    throw ApiError.serviceUnavailable(
      'Online payment is not available right now. Please choose Cash on Delivery.',
    );
  }

  // 4. External call BEFORE the transaction. Transactions may be retried and must not contain side effects.
  //    If the transaction then fails, the gateway order is simply never paid (harmless).
  const providerOrder = isOnline
    ? await paymentProvider.createOrder({
        amountPaise: Math.round(pricing.totalAmount * 100),
        receipt: orderNumber,
        notes: { userId },
      })
    : null;

  // 5. Atomically: reserve stock, create the order, and (for COD) empty the bag.
  try {
    const order = await withTransaction(async session => {
      await reserveStock(items, session);
      const [created] = await Order.create(
        [
          {
            orderNumber,
            userId,
            items: items.map(i => ({ ...i, sellerId: sellerOf.get(i.productId.toString()) })),
            shippingAddress: address.toObject(),
            pricing,
            payment: {
              method: input.paymentMethod,
              status: 'PENDING',
              provider: isOnline ? paymentProvider.name : undefined,
              providerOrderId: providerOrder?.providerOrderId,
            },
            status: isOnline ? 'PENDING_PAYMENT' : 'PLACED',
            statusHistory: [
              {
                status: isOnline ? 'PENDING_PAYMENT' : 'PLACED',
                at: now,
                note: isOnline ? 'Awaiting payment' : 'Order placed (Cash on Delivery)',
              },
            ],
            paymentExpiresAt: isOnline
              ? new Date(now.getTime() + env.PENDING_ORDER_TTL_MINUTES * 60_000)
              : undefined,
            estimatedDeliveryDate: addDays(now, 4),
            idempotencyKey,
          },
        ],
        { session },
      );
      if (!isOnline) await emptyPurchasedLines(userId, items, session);
      return created;
    });

    log.info(
      { orderNumber, userId, method: input.paymentMethod, total: pricing.totalAmount },
      'Order created',
    );
    return { order: toView(order), payment: paymentInstructionsFor(order), replayed: false };
  } catch (err) {
    // Two concurrent requests with the same idempotency key: the unique index lets only one through.
    if (idempotencyKey && err instanceof mongoose.mongo.MongoServerError && err.code === 11000) {
      const existing = await Order.findOne({ userId, idempotencyKey });
      if (existing)
        return { order: toView(existing), payment: paymentInstructionsFor(existing), replayed: true };
    }
    throw err;
  }
}

/** Removes the purchased lines from the bag (anything added to the bag after checkout started stays). */
async function emptyPurchasedLines(
  userId: string | Types.ObjectId,
  items: { productId: Types.ObjectId; size: string }[],
  session: ClientSession,
) {
  await Cart.updateOne(
    { userId },
    {
      $pull: { items: { $or: items.map(i => ({ productId: i.productId, size: i.size })) } },
      $set: { couponCode: null },
    },
    { session },
  );
}

// ---------------------------------------------------------------------------------------------
// Payment confirmation: browser callback (verifyPayment) and gateway webhook (markOrderPaid)
// ---------------------------------------------------------------------------------------------

/**
 * Idempotent, and safe to call from both the browser callback and the webhook in either order:
 * the state guard (status: PENDING_PAYMENT) means only the first caller transitions the order.
 */
export async function markOrderPaid(providerOrderId: string, paymentId: string) {
  const now = new Date();
  const paid = await withTransaction(async session => {
    const order = await Order.findOneAndUpdate(
      { 'payment.providerOrderId': providerOrderId, status: 'PENDING_PAYMENT' },
      {
        $set: {
          status: 'PLACED',
          'payment.status': 'PAID',
          'payment.paymentId': paymentId,
          'payment.paidAt': now,
        },
        $unset: { paymentExpiresAt: 1 },
        $push: { statusHistory: { status: 'PLACED', at: now, note: 'Payment received' } },
      },
      { session, returnDocument: 'after' },
    );
    if (order) await emptyPurchasedLines(order.userId, order.items, session);
    return order;
  });
  if (paid) {
    log.info({ orderNumber: paid.orderNumber, paymentId }, 'Payment captured');
    return paid;
  }

  const existing = await Order.findOne({ 'payment.providerOrderId': providerOrderId });
  if (!existing) throw ApiError.notFound('Order not found for this payment');
  if (
    existing.status === 'CANCELLED' &&
    existing.payment!.status !== 'REFUND_PENDING' &&
    existing.payment!.status !== 'PAID'
  ) {
    // Money arrived after the reservation expired: never keep it silently. Flag it for refund.
    existing.payment!.status = 'REFUND_PENDING';
    existing.payment!.paymentId = paymentId;
    await existing.save();
    log.warn(
      { orderNumber: existing.orderNumber, paymentId },
      'Payment received for an expired order: refund required',
    );
  }
  return existing;
}

export async function verifyPayment(
  userId: string,
  orderId: string,
  body: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string },
) {
  const order = isValidObjectId(orderId) ? await Order.findOne({ _id: orderId, userId }) : null;
  if (!order) throw ApiError.notFound('Order not found');

  const valid =
    order.payment?.providerOrderId === body.razorpay_order_id &&
    paymentProvider.verifyPaymentSignature({
      providerOrderId: body.razorpay_order_id,
      paymentId: body.razorpay_payment_id,
      signature: body.razorpay_signature,
    });
  if (!valid) {
    log.warn({ orderId, userId }, 'Payment signature verification failed');
    throw new ApiError(400, 'PAYMENT_VERIFICATION_FAILED', 'Payment could not be verified');
  }

  const result = await markOrderPaid(body.razorpay_order_id, body.razorpay_payment_id);
  if (result.status === 'CANCELLED') {
    throw ApiError.conflict(
      'This order expired before payment completed. Your payment will be refunded automatically.',
    );
  }
  return toView(result);
}

export async function markPaymentFailed(providerOrderId: string) {
  // Keep the order pending: the customer can retry inside the gateway until the reservation expires.
  await Order.updateOne(
    { 'payment.providerOrderId': providerOrderId, status: 'PENDING_PAYMENT' },
    { $set: { 'payment.status': 'FAILED' } },
  );
}

// ---------------------------------------------------------------------------------------------
// Cancellation, expiry, status changes
// ---------------------------------------------------------------------------------------------

async function cancelOrderInternal(orderId: string, note: string, ownerId?: string) {
  const now = new Date();
  return withTransaction(async session => {
    const order = await Order.findOne(
      { _id: orderId, status: { $in: CANCELLABLE }, ...(ownerId ? { userId: ownerId } : {}) },
      null,
      { session },
    );
    if (!order) return null;
    const wasPaid = order.payment!.status === 'PAID';
    order.status = 'CANCELLED';
    order.payment!.status = wasPaid ? 'REFUND_PENDING' : 'CANCELLED';
    order.paymentExpiresAt = undefined;
    order.statusHistory.push({ status: 'CANCELLED', at: now, note });
    await order.save({ session });
    await releaseStock(order.items, session);
    return order;
  });
}

export async function cancelOrder(actor: Actor, orderId: string, reason?: string) {
  if (!isValidObjectId(orderId)) throw ApiError.notFound('Order not found');
  const ownerId = actor.role === 'admin' ? undefined : actor.userId;
  const cancelled = await cancelOrderInternal(
    orderId,
    reason ?? (actor.role === 'admin' ? 'Cancelled by admin' : 'Cancelled by customer'),
    ownerId,
  );
  if (cancelled) return toView(cancelled);

  const existing = await Order.findOne({ _id: orderId, ...(ownerId ? { userId: ownerId } : {}) });
  if (!existing) throw ApiError.notFound('Order not found');
  throw ApiError.conflict(
    `An order that is ${existing.status.toLowerCase().replace(/_/g, ' ')} can no longer be cancelled`,
  );
}

/** Releases stock held by online orders that were never paid. Run periodically (see server.ts). */
export async function expirePendingOrders(now = new Date()) {
  const expired = await Order.find({ status: 'PENDING_PAYMENT', paymentExpiresAt: { $lte: now } })
    .select('_id')
    .limit(200);
  let count = 0;
  for (const o of expired) {
    if (await cancelOrderInternal(o._id.toString(), 'Payment not completed in time')) count++;
  }
  if (count) log.info({ count }, 'Expired unpaid orders and released their stock');
  return count;
}

export async function updateStatus(orderId: string, next: OrderStatus, note?: string) {
  if (!isValidObjectId(orderId)) throw ApiError.notFound('Order not found');
  if (next === 'CANCELLED') return cancelOrder({ userId: '', role: 'admin' }, orderId, note);

  const order = await Order.findById(orderId);
  if (!order) throw ApiError.notFound('Order not found');
  if (!TRANSITIONS[order.status].includes(next)) {
    throw ApiError.conflict(`Cannot move an order from ${order.status} to ${next}`, [
      { path: 'body.status', message: `Allowed: ${TRANSITIONS[order.status].join(', ') || 'none'}` },
    ]);
  }

  const now = new Date();
  // Guard on the current status: if someone else changed it meanwhile, this matches nothing (no lost update).
  const updated = await Order.findOneAndUpdate(
    { _id: orderId, status: order.status },
    {
      $set: {
        status: next,
        // Cash on delivery is collected at the door.
        ...(next === 'DELIVERED' && order.payment!.method === 'COD'
          ? { 'payment.status': 'PAID', 'payment.paidAt': now }
          : {}),
      },
      $push: { statusHistory: { status: next, at: now, note } },
    },
    { returnDocument: 'after' },
  );
  if (!updated) throw ApiError.conflict('The order was modified concurrently. Please refresh and retry.');
  return toView(updated);
}

// ---------------------------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------------------------

export async function getOrder(actor: Actor, orderId: string) {
  if (!isValidObjectId(orderId)) throw ApiError.notFound('Order not found');
  const order = await Order.findOne({
    _id: orderId,
    ...(actor.role === 'admin' ? {} : { userId: actor.userId }),
  });
  if (!order) throw ApiError.notFound('Order not found');
  return { order: toView(order), payment: paymentInstructionsFor(order) };
}

export async function listOrders(
  filter: { userId?: string; status?: OrderStatus; paymentStatus?: PaymentStatus; q?: string },
  page: number,
  limit: number,
) {
  const query = {
    ...(filter.userId ? { userId: filter.userId } : {}),
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.paymentStatus ? { 'payment.status': filter.paymentStatus } : {}),
    // Order numbers are upper-case: a case-insensitive "contains" search on the number.
    ...(filter.q ? { orderNumber: new RegExp(escapeRegex(filter.q.toUpperCase())) } : {}),
  };
  const [items, total] = await Promise.all([
    Order.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Order.countDocuments(query),
  ]);
  return {
    items: items.map(o => serializeDoc(o)),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

/**
 * A seller's view of the orders that contain their products. Each order is trimmed to the seller's OWN
 * line items (never another seller's), with a seller subtotal, and the shipping address is reduced to
 * the delivery area: the buyer's phone number and street address stay private.
 * Read-only: changing order status is an admin action.
 */
export async function listSellerOrders(
  sellerId: string,
  filter: { status?: OrderStatus },
  page: number,
  limit: number,
) {
  const seller = new Types.ObjectId(sellerId);
  const query = { 'items.sellerId': seller, ...(filter.status ? { status: filter.status } : {}) };
  const [docs, total] = await Promise.all([
    Order.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('orderNumber items shippingAddress payment.method payment.status status createdAt')
      .lean(),
    Order.countDocuments(query),
  ]);
  const items = docs.map(o => {
    const mine = o.items.filter(i => i.sellerId?.equals(seller));
    const { name, city, state, pincode } = o.shippingAddress ?? {};
    return {
      id: String(o._id),
      orderNumber: o.orderNumber,
      status: o.status,
      payment: { method: o.payment?.method, status: o.payment?.status },
      shipTo: { name, city, state, pincode },
      items: mine.map(i => ({
        productId: String(i.productId),
        title: i.title,
        brand: i.brand,
        slug: i.slug,
        image: i.image,
        size: i.size,
        price: i.price,
        quantity: i.quantity,
      })),
      sellerTotal: mine.reduce((sum, i) => sum + i.price * i.quantity, 0),
      createdAt: o.createdAt,
    };
  });
  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

/** Admin order view: the full order plus who bought it. */
export async function getAdminOrder(orderId: string) {
  if (!isValidObjectId(orderId)) throw ApiError.notFound('Order not found');
  const order = await Order.findById(orderId);
  if (!order) throw ApiError.notFound('Order not found');
  const buyer = await User.findById(order.userId).select('name email mobile isBlocked').lean();
  return {
    ...toView(order),
    buyer: buyer
      ? {
          id: String(buyer._id),
          name: buyer.name,
          email: buyer.email,
          mobile: buyer.mobile,
          isBlocked: !!buyer.isBlocked,
        }
      : null, // account deleted
  };
}

/**
 * Records that a cancelled, paid order's money was returned. Only REFUND_PENDING → REFUNDED is allowed,
 * and the update is conditional, so two admins clicking at once can't both "refund" it.
 * The money itself moves in the payment gateway (Razorpay dashboard); in demo mode nothing real is charged.
 */
export async function markRefunded(orderId: string, reference?: string) {
  if (!isValidObjectId(orderId)) throw ApiError.notFound('Order not found');
  const updated = await Order.findOneAndUpdate(
    { _id: orderId, 'payment.status': 'REFUND_PENDING' },
    {
      $set: {
        'payment.status': 'REFUNDED',
        'payment.refundedAt': new Date(),
        ...(reference ? { 'payment.refundReference': reference } : {}),
      },
    },
    { returnDocument: 'after' },
  );
  if (!updated) {
    const exists = await Order.exists({ _id: orderId });
    if (!exists) throw ApiError.notFound('Order not found');
    throw ApiError.conflict('This order has no refund waiting (already refunded, or never paid)');
  }
  return getAdminOrder(orderId);
}
