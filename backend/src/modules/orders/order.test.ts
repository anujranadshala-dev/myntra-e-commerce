import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createProduct, createUser } from '../../test/helpers.js';
import { Product } from '../products/product.model.js';
import { Cart } from '../cart/cart.model.js';
import { Order } from './order.model.js';
import { expirePendingOrders } from './order.service.js';
import { mockWebhookSignature } from '../payments/payment.provider.js';

const app = createApp();
type Ctx = Awaited<ReturnType<typeof createUser>>;
let seller: Ctx;
let admin: Ctx;

beforeAll(async () => {
  [seller, admin] = await Promise.all([createUser('seller'), createUser('admin')]);
});

const ADDRESS = {
  name: 'Asha',
  mobile: '9876543210',
  pincode: '560001',
  address: '12 MG Road',
  city: 'Bengaluru',
  state: 'Karnataka',
};

/** A shopper with a saved address and the given products in their bag. */
async function shopperWithCart(lines: { productId: string; size?: string; quantity?: number }[]) {
  const shopper = await createUser('user');
  const addr = await request(app)
    .post('/api/v1/users/me/addresses')
    .set('Authorization', shopper.auth)
    .send(ADDRESS);
  for (const l of lines) {
    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', shopper.auth)
      .send({ size: 'M', quantity: 1, ...l })
      .expect(200);
  }
  return { ...shopper, addressId: addr.body.data[0].id as string };
}

const checkout = (
  s: { auth: string; addressId: string },
  paymentMethod: 'COD' | 'RAZORPAY' = 'COD',
  key?: string,
) => {
  const req = request(app).post('/api/v1/orders').set('Authorization', s.auth);
  if (key) req.set('Idempotency-Key', key);
  return req.send({ addressId: s.addressId, paymentMethod });
};

const stockOf = async (id: string) => (await Product.findById(id).lean())!.stock;

describe('checkout (COD)', () => {
  it('creates the order from server-side prices, reserves stock and empties the bag', async () => {
    const p = await createProduct(seller.user.id, { price: 1500, originalPrice: 3000, stock: 10 });
    const s = await shopperWithCart([{ productId: p.id, quantity: 2 }]);

    // Extra fields such as a client-sent price are stripped by validation and never used.
    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', s.auth)
      .send({ addressId: s.addressId, paymentMethod: 'COD', totalAmount: 1 })
      .expect(201);

    const order = res.body.data.order;
    expect(order).toMatchObject({
      status: 'PLACED',
      payment: { method: 'COD', status: 'PENDING' },
      pricing: { subtotal: 3000, totalAmount: 3000 },
      shippingAddress: { city: 'Bengaluru' },
    });
    expect(order.orderNumber).toMatch(/^MYN-/);
    expect(order.items[0]).toMatchObject({ title: p.title, price: 1500, quantity: 2 });
    expect(res.body.data.payment).toBeNull();
    expect(await stockOf(p.id)).toBe(8);
    expect((await Cart.findOne({ userId: s.user._id }))!.items).toHaveLength(0);
  });

  it('rejects an empty bag and an address that is not yours', async () => {
    const s = await shopperWithCart([]);
    await checkout(s).expect(422);
    const other = await shopperWithCart([]);
    const p = await createProduct(seller.user.id);
    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', s.auth)
      .send({ productId: p.id, size: 'M' });
    const res = await checkout({ auth: s.auth, addressId: other.addressId }).expect(422);
    expect(res.body.error.details[0].path).toBe('body.addressId');
  });

  it('the order is a snapshot: later price changes do not alter it', async () => {
    const p = await createProduct(seller.user.id, { price: 999, originalPrice: 1999 });
    const s = await shopperWithCart([{ productId: p.id }]);
    const { body } = await checkout(s).expect(201);
    await Product.updateOne({ _id: p._id }, { price: 1999, title: 'Renamed' });
    const fetched = await request(app)
      .get(`/api/v1/orders/${body.data.order.id}`)
      .set('Authorization', s.auth)
      .expect(200);
    expect(fetched.body.data.order.items[0]).toMatchObject({ price: 999, title: p.title });
  });
});

describe('inventory integrity', () => {
  it('RACE: two shoppers buy the last unit at the same time → exactly one succeeds, stock never negative', async () => {
    const p = await createProduct(seller.user.id, { stock: 1 });
    const [a, b] = await Promise.all([
      shopperWithCart([{ productId: p.id }]),
      shopperWithCart([{ productId: p.id }]),
    ]);

    const results = await Promise.all([checkout(a), checkout(b)]);
    expect(results.map(r => r.status).sort()).toEqual([201, 409]);
    expect(results.find(r => r.status === 409)!.body.error.code).toBe('OUT_OF_STOCK');
    expect(await stockOf(p.id)).toBe(0);
    expect(await Order.countDocuments({ 'items.productId': p._id })).toBe(1);
  });

  it('ROLLBACK: if any line fails, no stock is taken for the others (all-or-nothing)', async () => {
    const plenty = await createProduct(seller.user.id, { stock: 10 });
    const scarce = await createProduct(seller.user.id, { stock: 1 });
    const s = await shopperWithCart([{ productId: plenty.id, quantity: 2 }, { productId: scarce.id }]);
    // Someone else buys the scarce item after it was added to this bag.
    await Product.updateOne({ _id: scarce._id }, { stock: 0 });

    await checkout(s).expect(409);
    expect(await stockOf(plenty.id)).toBe(10);
    expect(await Order.countDocuments({ userId: s.user._id })).toBe(0);
  });

  it('two sizes of one product draw from the same stock', async () => {
    const p = await createProduct(seller.user.id, { stock: 3 });
    const s = await shopperWithCart([
      { productId: p.id, size: 'M', quantity: 2 },
      { productId: p.id, size: 'L', quantity: 1 },
    ]);
    await checkout(s).expect(201);
    expect(await stockOf(p.id)).toBe(0);
  });
});

describe('idempotency', () => {
  it('retrying with the same Idempotency-Key returns the same order (200) and reserves stock once', async () => {
    const p = await createProduct(seller.user.id, { stock: 5 });
    const s = await shopperWithCart([{ productId: p.id }]);
    const first = await checkout(s, 'COD', 'checkout-attempt-0001').expect(201);
    const retry = await checkout(s, 'COD', 'checkout-attempt-0001').expect(200);
    expect(retry.body.data.order.id).toBe(first.body.data.order.id);
    expect(await stockOf(p.id)).toBe(4);
  });

  it('concurrent requests with the same key create a single order', async () => {
    const p = await createProduct(seller.user.id, { stock: 5 });
    const s = await shopperWithCart([{ productId: p.id }]);
    const results = await Promise.all([
      checkout(s, 'COD', 'double-click-key-01'),
      checkout(s, 'COD', 'double-click-key-01'),
    ]);
    const ids = new Set(results.filter(r => r.status < 300).map(r => r.body.data.order.id));
    expect(ids.size).toBe(1);
    expect(await Order.countDocuments({ userId: s.user._id })).toBe(1);
  });
});

describe('online payment (mock gateway, Razorpay-compatible signatures)', () => {
  async function startOnlineCheckout(stock = 5) {
    const p = await createProduct(seller.user.id, { stock, price: 1200, originalPrice: 2400 });
    const s = await shopperWithCart([{ productId: p.id }]);
    const res = await checkout(s, 'RAZORPAY').expect(201);
    return { p, s, order: res.body.data.order, payment: res.body.data.payment };
  }
  const gatewayPay = (s: { auth: string }, providerOrderId: string) =>
    request(app).post('/api/v1/payments/mock/pay').set('Authorization', s.auth).send({ providerOrderId });

  it('creates a pending order with payment instructions; stock is reserved but the bag is kept until paid', async () => {
    const { p, s, order, payment } = await startOnlineCheckout();
    expect(order.status).toBe('PENDING_PAYMENT');
    expect(payment).toMatchObject({ provider: 'mock', amountPaise: 120000, currency: 'INR' });
    expect(await stockOf(p.id)).toBe(4);
    expect((await Cart.findOne({ userId: s.user._id }))!.items).toHaveLength(1);
  });

  it('valid signature → PLACED + PAID, bag emptied; verifying again is idempotent', async () => {
    const { s, order, payment } = await startOnlineCheckout();
    const gateway = (await gatewayPay(s, payment.providerOrderId).expect(200)).body.data;

    const verified = await request(app)
      .post(`/api/v1/orders/${order.id}/verify-payment`)
      .set('Authorization', s.auth)
      .send(gateway)
      .expect(200);
    expect(verified.body.data).toMatchObject({
      status: 'PLACED',
      payment: { status: 'PAID', paymentId: gateway.razorpay_payment_id },
    });
    expect((await Cart.findOne({ userId: s.user._id }))!.items).toHaveLength(0);

    await request(app)
      .post(`/api/v1/orders/${order.id}/verify-payment`)
      .set('Authorization', s.auth)
      .send(gateway)
      .expect(200);
  });

  it('a forged signature is rejected and the order stays unpaid', async () => {
    const { s, order, payment } = await startOnlineCheckout();
    const res = await request(app)
      .post(`/api/v1/orders/${order.id}/verify-payment`)
      .set('Authorization', s.auth)
      .send({
        razorpay_order_id: payment.providerOrderId,
        razorpay_payment_id: 'pay_fake',
        razorpay_signature: 'deadbeef',
      })
      .expect(400);
    expect(res.body.error.code).toBe('PAYMENT_VERIFICATION_FAILED');
    expect((await Order.findById(order.id))!.status).toBe('PENDING_PAYMENT');
  });

  it("another user can't verify (or even see) someone else's order", async () => {
    const { s, order, payment } = await startOnlineCheckout();
    const gateway = (await gatewayPay(s, payment.providerOrderId)).body.data;
    const intruder = await createUser('user');
    await request(app)
      .post(`/api/v1/orders/${order.id}/verify-payment`)
      .set('Authorization', intruder.auth)
      .send(gateway)
      .expect(404);
    await request(app).get(`/api/v1/orders/${order.id}`).set('Authorization', intruder.auth).expect(404);
  });

  it('webhook: signed payment.captured marks the order paid (e.g. the user closed the tab); replays are harmless', async () => {
    const { order, payment } = await startOnlineCheckout();
    const body = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_webhook_1', order_id: payment.providerOrderId } } },
    });
    const send = (sig: string) =>
      request(app)
        .post('/api/v1/payments/razorpay/webhook')
        .set('Content-Type', 'application/json')
        .set('X-Razorpay-Signature', sig)
        .send(body);

    await send('bad-signature').expect(400);
    await send(mockWebhookSignature(body)).expect(200);
    await send(mockWebhookSignature(body)).expect(200);
    const stored = await Order.findById(order.id);
    expect(stored!.status).toBe('PLACED');
    expect(stored!.payment!.paymentId).toBe('pay_webhook_1');
    expect(stored!.statusHistory.filter(h => h.status === 'PLACED')).toHaveLength(1);
  });

  it('unpaid orders expire and release stock; a late payment is flagged for refund', async () => {
    const { p, s, order, payment } = await startOnlineCheckout(3);
    expect(await stockOf(p.id)).toBe(2);

    await Order.updateOne({ _id: order.id }, { paymentExpiresAt: new Date(Date.now() - 1000) });
    expect(await expirePendingOrders()).toBeGreaterThanOrEqual(1);
    expect(await stockOf(p.id)).toBe(3);
    expect((await Order.findById(order.id))!.status).toBe('CANCELLED');

    const gateway = (await gatewayPay(s, payment.providerOrderId)).body.data;
    await request(app)
      .post(`/api/v1/orders/${order.id}/verify-payment`)
      .set('Authorization', s.auth)
      .send(gateway)
      .expect(409);
    expect((await Order.findById(order.id))!.payment!.status).toBe('REFUND_PENDING');
  });

  it('starting a new checkout releases the previous unpaid attempt', async () => {
    const { p, s, order } = await startOnlineCheckout(5);
    await checkout(s, 'RAZORPAY').expect(201);
    expect((await Order.findById(order.id))!.status).toBe('CANCELLED');
    expect(await stockOf(p.id)).toBe(4); // one live reservation, not two
  });
});

describe('cancellation & status workflow', () => {
  it('customer cancels a placed order → stock is released', async () => {
    const p = await createProduct(seller.user.id, { stock: 4 });
    const s = await shopperWithCart([{ productId: p.id, quantity: 2 }]);
    const { body } = await checkout(s).expect(201);
    expect(await stockOf(p.id)).toBe(2);

    const res = await request(app)
      .post(`/api/v1/orders/${body.data.order.id}/cancel`)
      .set('Authorization', s.auth)
      .send({})
      .expect(200);
    expect(res.body.data).toMatchObject({ status: 'CANCELLED', payment: { status: 'CANCELLED' } });
    expect(await stockOf(p.id)).toBe(4);
    // Cancelling twice must not release stock twice.
    await request(app)
      .post(`/api/v1/orders/${body.data.order.id}/cancel`)
      .set('Authorization', s.auth)
      .send({})
      .expect(409);
    expect(await stockOf(p.id)).toBe(4);
  });

  it('admin advances status through the state machine; illegal jumps and late cancels are rejected', async () => {
    const p = await createProduct(seller.user.id, { stock: 5 });
    const s = await shopperWithCart([{ productId: p.id }]);
    const id = (await checkout(s).expect(201)).body.data.order.id;
    const move = (status: string, who = admin) =>
      request(app).patch(`/api/v1/admin/orders/${id}/status`).set('Authorization', who.auth).send({ status });

    await move('PROCESSING', s as unknown as Ctx).expect(403);
    await move('DELIVERED').expect(409);
    await move('PROCESSING').expect(200);
    await move('SHIPPED').expect(200);
    await request(app).post(`/api/v1/orders/${id}/cancel`).set('Authorization', s.auth).send({}).expect(409);
    await move('OUT_FOR_DELIVERY').expect(200);
    const delivered = await move('DELIVERED').expect(200);
    // Cash on delivery: payment is collected on delivery.
    expect(delivered.body.data.payment.status).toBe('PAID');
    expect(delivered.body.data.statusHistory.map((h: { status: string }) => h.status)).toEqual([
      'PLACED',
      'PROCESSING',
      'SHIPPED',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
    ]);
  });

  it('lists my orders newest first, and admin sees everyone', async () => {
    const p = await createProduct(seller.user.id, { stock: 10 });
    const s = await shopperWithCart([{ productId: p.id }]);
    await checkout(s).expect(201);
    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', s.auth)
      .send({ productId: p.id, size: 'L' });
    await checkout(s).expect(201);

    const mine = await request(app).get('/api/v1/orders').set('Authorization', s.auth).expect(200);
    expect(mine.body.meta.total).toBe(2);
    expect(new Date(mine.body.data[0].createdAt) >= new Date(mine.body.data[1].createdAt)).toBe(true);
    const all = await request(app)
      .get('/api/v1/admin/orders?limit=50')
      .set('Authorization', admin.auth)
      .expect(200);
    expect(all.body.meta.total).toBeGreaterThan(2);
  });
});
