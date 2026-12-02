import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createProduct, createUser, getRefreshCookie } from '../../test/helpers.js';
import { Cart } from '../cart/cart.model.js';
import { Order } from '../orders/order.model.js';
import { Product } from '../products/product.model.js';
import { RefreshToken } from '../auth/refreshToken.model.js';
import { User } from './user.model.js';

const app = createApp();

// Smallest valid PNG (1×1) and JPEG headers, as data URLs.
const PNG_1PX =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('profile', () => {
  it('reads and updates name and mobile; email is not editable', async () => {
    const u = await createUser('user');
    const me = await request(app).get('/api/v1/users/me').set('Authorization', u.auth).expect(200);
    expect(me.body.data.email).toBe(u.user.email);

    const res = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', u.auth)
      .send({ name: 'Asha Rao', mobile: '9876543210', email: 'hacker@evil.com' })
      .expect(200);
    expect(res.body.data).toMatchObject({ name: 'Asha Rao', mobile: '9876543210', email: u.user.email });

    const removed = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', u.auth)
      .send({ mobile: null })
      .expect(200);
    expect(removed.body.data.mobile).toBeUndefined();

    const bad = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', u.auth)
      .send({ mobile: '12345' })
      .expect(422);
    expect(bad.body.error.details[0].path).toBe('body.mobile');
  });

  it('avatar: verifies real image bytes, serves them cacheably, never leaks bytes in the user JSON', async () => {
    const u = await createUser('user');
    const up = await request(app)
      .put('/api/v1/users/me/avatar')
      .set('Authorization', u.auth)
      .send({ image: PNG_1PX })
      .expect(200);
    expect(up.body.data.avatarUrl).toMatch(new RegExp(`^/api/v1/users/${u.user.id}/avatar\\?v=\\d+$`));
    expect(up.body.data.avatar).toBeUndefined();

    const img = await request(app).get(up.body.data.avatarUrl).expect(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(img.headers['cache-control']).toMatch(/immutable/);

    // A script with an image MIME type is rejected: the type is sniffed from the bytes.
    const fake = `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
    const rejected = await request(app)
      .put('/api/v1/users/me/avatar')
      .set('Authorization', u.auth)
      .send({ image: fake })
      .expect(422);
    expect(rejected.body.error.details[0].message).toMatch(/not a valid image/);

    await request(app).delete('/api/v1/users/me/avatar').set('Authorization', u.auth).expect(200);
    await request(app).get(up.body.data.avatarUrl).expect(404);
  });
});

describe('change password', () => {
  it('requires the current password, signs out other sessions, keeps this device logged in', async () => {
    const u = await createUser('user', 'oldpassword1');
    // Two existing sessions (e.g. phone + laptop)
    const login = () =>
      request(app).post('/api/v1/auth/login').send({ email: u.user.email, password: 'oldpassword1' });
    const otherDevice = getRefreshCookie((await login()).headers['set-cookie'])!;
    await login();

    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', u.auth)
      .send({ currentPassword: 'wrong-one', newPassword: 'newpassword1' })
      .expect(422);

    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', u.auth)
      .send({ currentPassword: 'oldpassword1', newPassword: 'newpassword1' })
      .expect(200);
    expect(res.body.data.accessToken).toBeDefined();
    const thisDevice = getRefreshCookie(res.headers['set-cookie'])!;

    await request(app).post('/api/v1/auth/refresh').set('Cookie', otherDevice).expect(401); // signed out
    await request(app).post('/api/v1/auth/refresh').set('Cookie', thisDevice).expect(200); // still in
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: u.user.email, password: 'oldpassword1' })
      .expect(401);
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: u.user.email, password: 'newpassword1' })
      .expect(200);
  });

  it('rejects reusing the same password', async () => {
    const u = await createUser('user', 'samepassword1');
    await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', u.auth)
      .send({ currentPassword: 'samepassword1', newPassword: 'samepassword1' })
      .expect(422);
  });
});

describe('delete account', () => {
  const ADDRESS = {
    name: 'Asha',
    mobile: '9876543210',
    pincode: '560001',
    address: '12 MG Road',
    city: 'Bengaluru',
    state: 'Karnataka',
  };

  it('needs the password and a typed confirmation', async () => {
    const u = await createUser('user', 'password123');
    await request(app)
      .delete('/api/v1/auth/account')
      .set('Authorization', u.auth)
      .send({ password: 'password123' })
      .expect(422);
    await request(app)
      .delete('/api/v1/auth/account')
      .set('Authorization', u.auth)
      .send({ password: 'nope', confirm: 'DELETE' })
      .expect(422);
    expect(await User.exists({ _id: u.user._id })).toBeTruthy();
  });

  it('cancels open orders (stock back), scrubs personal data from order history, deletes everything else', async () => {
    const seller = await createUser('seller');
    const p = await createProduct(seller.user.id, { stock: 5 });
    const u = await createUser('user', 'password123');
    const addr = await request(app)
      .post('/api/v1/users/me/addresses')
      .set('Authorization', u.auth)
      .send(ADDRESS);
    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', u.auth)
      .send({ productId: p.id, size: 'M', quantity: 2 });
    await request(app)
      .post('/api/v1/orders')
      .set('Authorization', u.auth)
      .send({ addressId: addr.body.data[0].id, paymentMethod: 'COD' })
      .expect(201);
    await request(app)
      .post('/api/v1/cart/items')
      .set('Authorization', u.auth)
      .send({ productId: p.id, size: 'L' });
    expect((await Product.findById(p._id))!.stock).toBe(3);

    await request(app)
      .delete('/api/v1/auth/account')
      .set('Authorization', u.auth)
      .send({ password: 'password123', confirm: 'DELETE' })
      .expect(204);

    expect(await User.exists({ _id: u.user._id })).toBeNull();
    expect(await Cart.exists({ userId: u.user._id })).toBeNull();
    expect(await RefreshToken.exists({ userId: u.user._id })).toBeNull();
    expect((await Product.findById(p._id))!.stock).toBe(5); // open order cancelled → stock released
    const order = await Order.findOne({ userId: u.user._id }).lean();
    expect(order).toMatchObject({
      status: 'CANCELLED',
      shippingAddress: { name: 'Deleted user', mobile: '', city: 'Bengaluru' },
    });

    // The old access token is now useless for anything account-related.
    await request(app).get('/api/v1/users/me').set('Authorization', u.auth).expect(401);
  });

  it('is blocked while an order is on its way, and for admins', async () => {
    const u = await createUser('user', 'password123');
    await Order.collection.insertOne({
      orderNumber: `MYN-T-${Date.now()}`,
      userId: u.user._id,
      status: 'SHIPPED',
      items: [],
    });
    const res = await request(app)
      .delete('/api/v1/auth/account')
      .set('Authorization', u.auth)
      .send({ password: 'password123', confirm: 'DELETE' })
      .expect(409);
    expect(res.body.error.message).toMatch(/on its way/);

    const admin = await createUser('admin', 'password123');
    await request(app)
      .delete('/api/v1/auth/account')
      .set('Authorization', admin.auth)
      .send({ password: 'password123', confirm: 'DELETE' })
      .expect(403);
  });

  it("a seller's products are deactivated", async () => {
    const seller = await createUser('seller', 'password123');
    const p = await createProduct(seller.user.id);
    await request(app)
      .delete('/api/v1/auth/account')
      .set('Authorization', seller.auth)
      .send({ password: 'password123', confirm: 'DELETE' })
      .expect(204);
    expect((await Product.findById(p._id))!.isActive).toBe(false);
  });
});
