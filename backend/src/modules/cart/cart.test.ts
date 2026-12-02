import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createProduct, createUser } from '../../test/helpers.js';
import { Product } from '../products/product.model.js';
import { MAX_QTY_PER_ITEM } from '../pricing/pricing.js';

const app = createApp();
type Ctx = Awaited<ReturnType<typeof createUser>>;
let seller: Ctx;

beforeAll(async () => {
  seller = await createUser('seller');
});

async function freshShopper() {
  const shopper = await createUser('user');
  const api = {
    get: () => request(app).get('/api/v1/cart').set('Authorization', shopper.auth),
    add: (body: object) =>
      request(app).post('/api/v1/cart/items').set('Authorization', shopper.auth).send(body),
    patch: (id: string, quantity: number) =>
      request(app).patch(`/api/v1/cart/items/${id}`).set('Authorization', shopper.auth).send({ quantity }),
    remove: (id: string) =>
      request(app).delete(`/api/v1/cart/items/${id}`).set('Authorization', shopper.auth),
    coupon: (code: string) =>
      request(app).post('/api/v1/cart/coupon').set('Authorization', shopper.auth).send({ code }),
  };
  return { shopper, api };
}

describe('cart', () => {
  it('requires authentication', async () => {
    await request(app).get('/api/v1/cart').expect(401);
  });

  it('starts empty and adds items; the same product+size merges into one line', async () => {
    const { api } = await freshShopper();
    const empty = await api.get().expect(200);
    expect(empty.body.data).toMatchObject({ items: [], checkoutReady: false, summary: { totalAmount: 0 } });

    const p = await createProduct(seller.user.id, { price: 800, originalPrice: 1600, stock: 10 });
    await api.add({ productId: p.id, size: 'M' }).expect(200);
    const res = await api.add({ productId: p.id, size: 'M', quantity: 2 }).expect(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0]).toMatchObject({ quantity: 3, issue: null, product: { price: 800 } });
    expect(res.body.data.summary).toMatchObject({
      subtotal: 2400,
      totalMRP: 4800,
      deliveryFee: 0,
      totalAmount: 2400,
    });
  });

  it('validates size, stock and the per-item maximum', async () => {
    const { api } = await freshShopper();
    const p = await createProduct(seller.user.id, { stock: 2 });
    const badSize = await api.add({ productId: p.id, size: 'XXXL' }).expect(422);
    expect(badSize.body.error.details[0].path).toBe('body.size');

    const tooMany = await api.add({ productId: p.id, size: 'M', quantity: 3 }).expect(409);
    expect(tooMany.body.error).toMatchObject({ code: 'OUT_OF_STOCK', message: 'Only 2 left in stock' });

    await api.add({ productId: p.id, size: 'M', quantity: MAX_QTY_PER_ITEM + 1 }).expect(422);
  });

  it('prices are live: a product price change is reflected in the cart', async () => {
    const { api } = await freshShopper();
    const p = await createProduct(seller.user.id, { price: 1000, originalPrice: 2000 });
    await api.add({ productId: p.id, size: 'M' }).expect(200);
    await Product.updateOne({ _id: p._id }, { price: 1200 });
    expect((await api.get()).body.data.summary.subtotal).toBe(1200);
  });

  it('flags unavailable lines and blocks checkout instead of silently dropping them', async () => {
    const { api } = await freshShopper();
    const p = await createProduct(seller.user.id, { stock: 5 });
    await api.add({ productId: p.id, size: 'M', quantity: 3 }).expect(200);

    await Product.updateOne({ _id: p._id }, { stock: 1 });
    let cart = (await api.get()).body.data;
    expect(cart.items[0].issue).toBe('INSUFFICIENT_STOCK');
    expect(cart.checkoutReady).toBe(false);
    expect(cart.summary.subtotal).toBe(0); // only purchasable lines are priced

    await Product.updateOne({ _id: p._id }, { isActive: false });
    cart = (await api.get()).body.data;
    expect(cart.items[0].issue).toBe('UNAVAILABLE');
  });

  it('updates quantity and removes lines', async () => {
    const { api } = await freshShopper();
    const p = await createProduct(seller.user.id, { stock: 10 });
    const added = await api.add({ productId: p.id, size: 'L' }).expect(200);
    const lineId = added.body.data.items[0].id;
    expect((await api.patch(lineId, 4).expect(200)).body.data.items[0].quantity).toBe(4);
    expect((await api.remove(lineId).expect(200)).body.data.items).toHaveLength(0);
    await api.remove(lineId).expect(404);
  });

  it('coupons: rejects unknown codes and codes below the minimum; applies valid ones', async () => {
    const { api } = await freshShopper();
    const cheap = await createProduct(seller.user.id, { price: 500, originalPrice: 1000 });
    await api.add({ productId: cheap.id, size: 'M' }).expect(200);
    expect((await api.coupon('NOPE').expect(422)).body.error.details[0].message).toBe('Invalid coupon code');
    expect((await api.coupon('MYNTRA200').expect(422)).body.error.details[0].message).toMatch(
      /more to use MYNTRA200/,
    );

    const pricey = await createProduct(seller.user.id, { price: 2500, originalPrice: 5000 });
    await api.add({ productId: pricey.id, size: 'M' }).expect(200);
    const res = await api.coupon('myntra200').expect(200);
    expect(res.body.data.summary).toMatchObject({
      couponCode: 'MYNTRA200',
      couponDiscount: 200,
      totalAmount: 2800,
    });
  });

  it('lists available coupons publicly', async () => {
    const res = await request(app).get('/api/v1/coupons').expect(200);
    expect(res.body.data.map((c: { code: string }) => c.code)).toContain('MYNTRA200');
  });
});

describe('wishlist', () => {
  it('add/remove are idempotent and return populated products', async () => {
    const shopper = await createUser('user');
    const p = await createProduct(seller.user.id);
    const put = () => request(app).put(`/api/v1/wishlist/${p.id}`).set('Authorization', shopper.auth);
    await put().expect(200);
    const twice = await put().expect(200);
    expect(twice.body.data.productIds).toEqual([p.id]);
    expect(twice.body.data.products[0].title).toBe(p.title);

    const del = await request(app)
      .delete(`/api/v1/wishlist/${p.id}`)
      .set('Authorization', shopper.auth)
      .expect(200);
    expect(del.body.data.productIds).toEqual([]);
    await request(app)
      .put('/api/v1/wishlist/000000000000000000000000')
      .set('Authorization', shopper.auth)
      .expect(404);
  });
});

describe('addresses', () => {
  const body = {
    name: 'Asha',
    mobile: '9876543210',
    pincode: '560001',
    address: '12 MG Road',
    city: 'Bengaluru',
    state: 'Karnataka',
  };

  it('keeps exactly one default address', async () => {
    const shopper = await createUser('user');
    const post = (b: object) =>
      request(app).post('/api/v1/users/me/addresses').set('Authorization', shopper.auth).send(b);

    const first = await post(body).expect(201);
    expect(first.body.data[0].isDefault).toBe(true); // the first address becomes the default

    const second = await post({ ...body, name: 'Office', isDefault: true }).expect(201);
    expect(second.body.data.filter((a: { isDefault: boolean }) => a.isDefault)).toHaveLength(1);
    const officeId = second.body.data.find((a: { name: string }) => a.name === 'Office').id;

    const afterDelete = await request(app)
      .delete(`/api/v1/users/me/addresses/${officeId}`)
      .set('Authorization', shopper.auth)
      .expect(200);
    expect(afterDelete.body.data).toHaveLength(1);
    expect(afterDelete.body.data[0].isDefault).toBe(true); // the remaining address was promoted
  });

  it('validates Indian mobile numbers and PIN codes', async () => {
    const shopper = await createUser('user');
    const res = await request(app)
      .post('/api/v1/users/me/addresses')
      .set('Authorization', shopper.auth)
      .send({ ...body, mobile: '12345', pincode: '000000' })
      .expect(422);
    expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
      'body.mobile',
      'body.pincode',
    ]);
  });
});
