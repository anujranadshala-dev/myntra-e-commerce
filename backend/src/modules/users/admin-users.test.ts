import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Types } from 'mongoose';
import { createApp } from '../../app.js';
import { createProduct, createUser, getRefreshCookie } from '../../test/helpers.js';
import { Order, type OrderStatus } from '../orders/order.model.js';

const app = createApp();
type Ctx = Awaited<ReturnType<typeof createUser>>;
let admin: Ctx, otherAdmin: Ctx, seller: Ctx, shopper: Ctx;
const tag = `au${Date.now()}`;

const order = (userId: Types.ObjectId, status: OrderStatus, totalAmount: number, n: number) => ({
  orderNumber: `TEST-AU-${n}-${Date.now()}`,
  userId,
  items: [
    {
      productId: shopper.user._id,
      title: 'T',
      brand: 'B',
      size: 'M',
      price: totalAmount,
      originalPrice: totalAmount,
      quantity: 1,
    },
  ],
  shippingAddress: {
    name: 'A',
    mobile: '9876543210',
    pincode: '560001',
    address: 'x',
    city: 'B',
    state: 'K',
  },
  pricing: { totalMRP: totalAmount, discountOnMRP: 0, subtotal: totalAmount, totalAmount },
  payment: { method: 'COD' as const, status: 'PENDING' as const },
  status,
  statusHistory: [],
});

const login = (email: string, password = 'password123') =>
  request(app).post('/api/v1/auth/login').send({ email, password });

beforeAll(async () => {
  [admin, otherAdmin, seller, shopper] = await Promise.all([
    createUser('admin'),
    createUser('admin'),
    createUser('seller'),
    createUser('user'),
  ]);
  shopper.user.name = `Priya ${tag}`;
  await shopper.user.save();
  await createProduct(seller.user.id);
  await Order.create([
    order(shopper.user._id, 'DELIVERED', 1500, 1),
    order(shopper.user._id, 'PLACED', 500, 2),
    order(shopper.user._id, 'CANCELLED', 9999, 3), // not a sale: not counted as spend
  ]);
});

describe('GET /admin/users', () => {
  it('finds accounts by name or email, with order count and spend', async () => {
    const res = await request(app).get(`/api/v1/admin/users?q=${tag}`).set('Authorization', admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    const [u] = res.body.data;
    expect(u.email).toBe(shopper.user.email);
    expect(u.stats).toEqual({ orders: 3, spent: 2000, products: 0 });
    expect(u.passwordHash).toBeUndefined();
  });

  it('filters by role and shows a seller’s live products', async () => {
    const res = await request(app)
      .get(`/api/v1/admin/users?role=seller&q=${encodeURIComponent(seller.user.email)}`)
      .set('Authorization', admin.auth);
    expect(res.body.data[0].stats.products).toBe(1);
  });

  it('is for admins only', async () => {
    expect((await request(app).get('/api/v1/admin/users').set('Authorization', seller.auth)).status).toBe(
      403,
    );
    expect((await request(app).get('/api/v1/admin/users').set('Authorization', shopper.auth)).status).toBe(
      403,
    );
  });

  it('returns one account with its latest orders', async () => {
    const res = await request(app)
      .get(`/api/v1/admin/users/${shopper.user.id}`)
      .set('Authorization', admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.data.recentOrders).toHaveLength(3);
    expect(res.body.data.recentOrders[0]).toHaveProperty('orderNumber');
  });
});

describe('PATCH /admin/users/:id', () => {
  const patch = (id: string, body: object, as = admin) =>
    request(app).patch(`/api/v1/admin/users/${id}`).set('Authorization', as.auth).send(body);

  it('turns a shopper into a seller and back', async () => {
    const u = await createUser('user');
    expect((await patch(u.user.id, { role: 'seller' })).body.data.role).toBe('seller');
    expect((await patch(u.user.id, { role: 'user' })).body.data.role).toBe('user');
  });

  it('refuses to demote a seller who still has live products', async () => {
    const res = await patch(seller.user.id, { role: 'user' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/1 live product/);
  });

  it('never changes your own account or another admin, and never grants admin', async () => {
    expect((await patch(admin.user.id, { isBlocked: true })).status).toBe(403);
    expect((await patch(otherAdmin.user.id, { isBlocked: true })).status).toBe(403);
    expect((await patch(shopper.user.id, { role: 'admin' })).status).toBe(422);
  });

  it('blocking ends sessions and stops logins; unblocking lets them back in', async () => {
    const u = await createUser('user');
    const first = await login(u.user.email);
    const cookie = getRefreshCookie(first.headers['set-cookie'])!;

    const blocked = await patch(u.user.id, { isBlocked: true });
    expect(blocked.body.data.isBlocked).toBe(true);

    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(401);
    const denied = await login(u.user.email);
    expect(denied.status).toBe(403);
    expect(denied.body.error.message).toMatch(/blocked/);
    // A wrong password still gets the generic answer: no hint that the account exists or is blocked.
    expect((await login(u.user.email, 'wrong-password')).status).toBe(401);

    await patch(u.user.id, { isBlocked: false });
    expect((await login(u.user.email)).status).toBe(200);
  });

  it('filters blocked accounts', async () => {
    const u = await createUser('user');
    await patch(u.user.id, { isBlocked: true });
    const res = await request(app)
      .get(`/api/v1/admin/users?blocked=true&q=${encodeURIComponent(u.user.email)}`)
      .set('Authorization', admin.auth);
    expect(res.body.data).toHaveLength(1);
  });
});
