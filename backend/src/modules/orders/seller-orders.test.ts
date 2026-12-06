import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createProduct, createUser } from '../../test/helpers.js';
import { Order, type OrderStatus } from './order.model.js';

const app = createApp();
type Ctx = Awaited<ReturnType<typeof createUser>>;
let sellerA: Ctx, sellerB: Ctx, admin: Ctx, shopper: Ctx;

let n = 0;
async function placeOrder(
  status: OrderStatus,
  lines: { product: Awaited<ReturnType<typeof createProduct>>; price: number; quantity: number }[],
) {
  n += 1;
  return Order.create({
    orderNumber: `TEST-SO-${n}-${Date.now()}`,
    userId: shopper.user._id,
    items: lines.map(l => ({
      productId: l.product._id,
      sellerId: l.product.sellerId,
      title: l.product.title,
      brand: l.product.brand,
      size: 'M',
      price: l.price,
      originalPrice: l.price * 2,
      quantity: l.quantity,
    })),
    shippingAddress: {
      name: 'Asha',
      mobile: '9876543210',
      pincode: '560001',
      address: '12 MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
    },
    pricing: { totalMRP: 9000, discountOnMRP: 4500, subtotal: 4500, totalAmount: 4500 },
    payment: { method: 'COD', status: 'PENDING' },
    status,
    statusHistory: [],
    estimatedDeliveryDate: new Date(),
  });
}

beforeAll(async () => {
  [sellerA, sellerB, admin, shopper] = await Promise.all([
    createUser('seller'),
    createUser('seller'),
    createUser('admin'),
    createUser('user'),
  ]);
  const [shirtA, shoesB] = await Promise.all([
    createProduct(sellerA.user.id, { title: 'Seller A Oxford Shirt' }),
    createProduct(sellerB.user.id, { title: 'Seller B Runner Shoes', brand: 'Puma' }),
  ]);
  await placeOrder('PLACED', [
    { product: shirtA, price: 1000, quantity: 2 },
    { product: shoesB, price: 2500, quantity: 1 },
  ]);
  await placeOrder('DELIVERED', [{ product: shirtA, price: 900, quantity: 1 }]);
  await placeOrder('PLACED', [{ product: shoesB, price: 2500, quantity: 1 }]);
});

describe('GET /seller/orders', () => {
  it("returns only orders with the seller's products, trimmed to their own line items", async () => {
    const res = await request(app).get('/api/v1/seller/orders').set('Authorization', sellerA.auth);

    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(2);
    const mixed = res.body.data.find((o: { status: string }) => o.status === 'PLACED');
    expect(mixed.items).toHaveLength(1);
    expect(mixed.items[0].title).toBe('Seller A Oxford Shirt');
    expect(mixed.sellerTotal).toBe(2000); // only A's lines, not the whole order total
    expect(JSON.stringify(res.body.data)).not.toContain('Seller B');
  });

  it("hides the buyer's phone number, street address and the order's full pricing", async () => {
    const res = await request(app).get('/api/v1/seller/orders').set('Authorization', sellerA.auth);
    const order = res.body.data[0];

    expect(order.shipTo).toEqual({ name: 'Asha', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' });
    const raw = JSON.stringify(res.body.data);
    expect(raw).not.toContain('9876543210');
    expect(raw).not.toContain('MG Road');
    expect(order.pricing).toBeUndefined();
    expect(order.userId).toBeUndefined();
  });

  it('filters by status', async () => {
    const res = await request(app)
      .get('/api/v1/seller/orders?status=DELIVERED')
      .set('Authorization', sellerA.auth);
    expect(res.body.meta.total).toBe(1);
    expect(res.body.data[0].sellerTotal).toBe(900);
  });

  it('is empty for a seller with no sales, and an admin sees only their own sales here', async () => {
    const res = await request(app).get('/api/v1/seller/orders').set('Authorization', admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it('rejects shoppers (403) and anonymous calls (401)', async () => {
    expect((await request(app).get('/api/v1/seller/orders').set('Authorization', shopper.auth)).status).toBe(
      403,
    );
    expect((await request(app).get('/api/v1/seller/orders')).status).toBe(401);
  });
});

describe('GET /products/mine (search and scope)', () => {
  it('lets a seller search their own products, never anyone else’s, even with scope=all', async () => {
    const own = await request(app).get('/api/v1/products/mine?q=oxford').set('Authorization', sellerA.auth);
    expect(own.body.data.map((p: { title: string }) => p.title)).toEqual(['Seller A Oxford Shirt']);

    const sneaky = await request(app)
      .get('/api/v1/products/mine?scope=all&q=runner')
      .set('Authorization', sellerA.auth);
    expect(sneaky.body.data).toEqual([]);
  });

  it('shows an admin the whole catalogue by default, and only their own with scope=mine', async () => {
    const all = await request(app).get('/api/v1/products/mine?q=Seller B').set('Authorization', admin.auth);
    expect(all.body.data).toHaveLength(1);

    const mine = await request(app)
      .get('/api/v1/products/mine?scope=mine&q=Seller B')
      .set('Authorization', admin.auth);
    expect(mine.body.data).toEqual([]);
  });

  it('treats regex characters in the search as plain text', async () => {
    const res = await request(app).get('/api/v1/products/mine?q=.*').set('Authorization', sellerA.auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });
});
