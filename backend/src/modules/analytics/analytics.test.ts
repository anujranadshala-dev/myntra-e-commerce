import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { createApp } from '../../app.js';
import { createProduct, createUser } from '../../test/helpers.js';
import { Order } from '../orders/order.model.js';
import { getOverview } from './analytics.service.js';

const app = createApp();
type Ctx = Awaited<ReturnType<typeof createUser>>;
let sellerA: Ctx, sellerB: Ctx, admin: Ctx, shopper: Ctx;
let shirt: Awaited<ReturnType<typeof createProduct>>, shoes: Awaited<ReturnType<typeof createProduct>>;

// A dedicated window far from "now", so other test files' orders can't leak into the numbers.
const BASE = new Date('2025-03-10T00:00:00+05:30'); // midnight IST
const at = (dayOffset: number, hourIst = 12) =>
  new Date(BASE.getTime() + dayOffset * 86_400_000 + hourIst * 3_600_000);
const RANGE = { from: BASE, to: new Date(BASE.getTime() + 3 * 86_400_000) }; // 3 days

let n = 0;
function order(opts: {
  createdAt: Date;
  status: string;
  paymentStatus: string;
  method?: string;
  lines: { product: typeof shirt; sellerId: string; price: number; quantity: number }[];
  total: number;
}) {
  n += 1;
  return {
    orderNumber: `TEST-AN-${n}-${Date.now()}`,
    userId: shopper.user._id,
    items: opts.lines.map(l => ({
      productId: l.product._id,
      sellerId: new Types.ObjectId(l.sellerId),
      title: l.product.title,
      brand: l.product.brand,
      slug: l.product.slug,
      size: 'M',
      price: l.price,
      originalPrice: l.price * 2,
      quantity: l.quantity,
    })),
    shippingAddress: {
      name: 'A',
      mobile: '9876543210',
      pincode: '560001',
      address: 'x',
      city: 'B',
      state: 'K',
    },
    pricing: {
      totalMRP: opts.total * 2,
      discountOnMRP: opts.total,
      subtotal: opts.total,
      totalAmount: opts.total,
    },
    payment: { method: opts.method ?? 'RAZORPAY', status: opts.paymentStatus },
    status: opts.status,
    statusHistory: [],
    createdAt: opts.createdAt,
    updatedAt: opts.createdAt,
  };
}

beforeAll(async () => {
  [sellerA, sellerB, admin, shopper] = await Promise.all([
    createUser('seller'),
    createUser('seller'),
    createUser('admin'),
    createUser('user'),
  ]);
  shirt = await createProduct(sellerA.user.id, { title: 'Analytics Shirt', brand: 'BrandA', stock: 2 });
  shoes = await createProduct(sellerB.user.id, { title: 'Analytics Shoes', brand: 'BrandB', stock: 50 });

  // lean insert with explicit timestamps (bypasses Mongoose's automatic createdAt)
  await Order.collection.insertMany([
    // Day 0: paid, mixed-seller order: 2 shirts (A) + 1 shoes (B) = 1000 + 3000
    order({
      createdAt: at(0),
      status: 'DELIVERED',
      paymentStatus: 'PAID',
      total: 4000,
      lines: [
        { product: shirt, sellerId: sellerA.user.id, price: 500, quantity: 2 },
        { product: shoes, sellerId: sellerB.user.id, price: 3000, quantity: 1 },
      ],
    }),
    // Day 0 at 23:30 IST (18:00 UTC): must count on day 0 in IST, not day 1
    order({
      createdAt: at(0, 23.5),
      status: 'PLACED',
      paymentStatus: 'PENDING',
      method: 'COD',
      total: 500,
      lines: [{ product: shirt, sellerId: sellerA.user.id, price: 500, quantity: 1 }],
    }),
    // Day 1: cancelled (counts in orders and cancellation rate, not in GMV)
    order({
      createdAt: at(1),
      status: 'CANCELLED',
      paymentStatus: 'CANCELLED',
      total: 3000,
      lines: [{ product: shoes, sellerId: sellerB.user.id, price: 3000, quantity: 1 }],
    }),
    // Day 1: unpaid online order: excluded from analytics entirely
    order({
      createdAt: at(1),
      status: 'PENDING_PAYMENT',
      paymentStatus: 'PENDING',
      total: 9999,
      lines: [{ product: shoes, sellerId: sellerB.user.id, price: 9999, quantity: 1 }],
    }),
    // Previous period (3 days earlier): for the comparison
    order({
      createdAt: at(-2),
      status: 'DELIVERED',
      paymentStatus: 'PAID',
      total: 1000,
      lines: [{ product: shirt, sellerId: sellerA.user.id, price: 500, quantity: 2 }],
    }),
  ]);
});

describe('store overview (admin)', () => {
  it('computes KPIs with documented definitions', async () => {
    const o = await getOverview(RANGE);
    expect(o.kpis).toMatchObject({
      orders: 3, // excludes PENDING_PAYMENT
      cancelledOrders: 1,
      cancellationRate: 33.3,
      gmv: 4500, // non-cancelled order totals
      revenue: 4000, // only PAID
      unitsSold: 4, // 2 + 1 + 1 (cancelled excluded)
      avgOrderValue: 2250, // 4500 / 2 active orders
    });
    expect(o.previousKpis).toMatchObject({ orders: 1, gmv: 1000, revenue: 1000 });
  });

  it('buckets days in IST and fills empty days with zero', async () => {
    const o = await getOverview(RANGE);
    expect(o.salesByDay).toEqual([
      { date: '2025-03-10', gmv: 4500, orders: 2 }, // the 23:30 IST order stays on the 10th
      { date: '2025-03-11', gmv: 0, orders: 0 }, // only a cancelled order that day
      { date: '2025-03-12', gmv: 0, orders: 0 },
    ]);
  });

  it('breaks down status, payment method, products and brands', async () => {
    const o = await getOverview(RANGE);
    expect(o.ordersByStatus).toEqual(
      expect.arrayContaining([
        { status: 'DELIVERED', count: 1 },
        { status: 'PLACED', count: 1 },
        { status: 'CANCELLED', count: 1 },
      ]),
    );
    expect(o.paymentMethods).toEqual(
      expect.arrayContaining([
        { method: 'RAZORPAY', orders: 1, gmv: 4000 },
        { method: 'COD', orders: 1, gmv: 500 },
      ]),
    );
    expect(o.topProducts[0]).toMatchObject({ title: 'Analytics Shirt', unitsSold: 3, revenue: 1500 });
    expect(o.topBrands[0]).toMatchObject({ brand: 'BrandB', revenue: 3000 });
  });
});

describe('seller overview', () => {
  it("counts only the seller's own lines from mixed orders", async () => {
    const a = await getOverview(RANGE, { sellerId: sellerA.user.id });
    expect(a.kpis).toMatchObject({ orders: 2, gmv: 1500, revenue: 1000, unitsSold: 3, cancelledOrders: 0 });
    expect(a.topProducts.map(p => p.title)).toEqual(['Analytics Shirt']);
    expect(a.kpis.newCustomers).toBeNull();

    const b = await getOverview(RANGE, { sellerId: sellerB.user.id });
    expect(b.kpis).toMatchObject({ orders: 2, cancelledOrders: 1, gmv: 3000, revenue: 3000, unitsSold: 1 });
  });

  it('lists low-stock products for the seller only', async () => {
    const a = await getOverview(RANGE, { sellerId: sellerA.user.id });
    expect(a.lowStock.map(p => p.title)).toContain('Analytics Shirt');
    const b = await getOverview(RANGE, { sellerId: sellerB.user.id });
    expect(b.lowStock.map(p => p.title)).not.toContain('Analytics Shirt');
  });
});

describe('HTTP + RBAC', () => {
  const qs = `from=${RANGE.from.toISOString()}&to=${RANGE.to.toISOString()}`;

  it('admin endpoint is admin-only; seller endpoint is for sellers/admins', async () => {
    await request(app)
      .get(`/api/v1/admin/analytics/overview?${qs}`)
      .set('Authorization', admin.auth)
      .expect(200);
    await request(app)
      .get(`/api/v1/admin/analytics/overview?${qs}`)
      .set('Authorization', sellerA.auth)
      .expect(403);
    await request(app)
      .get(`/api/v1/seller/analytics/overview?${qs}`)
      .set('Authorization', sellerA.auth)
      .expect(200);
    await request(app)
      .get(`/api/v1/seller/analytics/overview?${qs}`)
      .set('Authorization', shopper.auth)
      .expect(403);
  });

  it('validates the date range', async () => {
    const bad = await request(app)
      .get('/api/v1/admin/analytics/overview?from=2026-02-01&to=2026-01-01')
      .set('Authorization', admin.auth)
      .expect(422);
    expect(bad.body.error.details[0].message).toMatch(/before/);
    await request(app)
      .get('/api/v1/admin/analytics/overview?days=1000')
      .set('Authorization', admin.auth)
      .expect(422);
  });

  it('trending: ranks by units sold in the window, excluding cancelled/unpaid orders', async () => {
    const recent = await createProduct(sellerA.user.id, { title: 'Trending Tee', brand: 'BrandT' });
    await Order.collection.insertOne(
      order({
        createdAt: new Date(),
        status: 'PLACED',
        paymentStatus: 'PAID',
        total: 5000,
        lines: [{ product: recent, sellerId: sellerA.user.id, price: 500, quantity: 10 }],
      }),
    );
    const res = await request(app).get('/api/v1/products/trending?days=7&limit=3').expect(200);
    expect(res.body.data[0]).toMatchObject({ title: 'Trending Tee', unitsSold: 10 });
  });
});
