import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createProduct, createUser } from '../../test/helpers.js';
import { Order } from './order.model.js';
import { Product } from '../products/product.model.js';

// Simulates production without Razorpay keys and ALLOW_MOCK_PAYMENTS=false.
vi.mock('../payments/payment.provider.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../payments/payment.provider.js')>()),
  onlinePaymentsAvailable: () => false,
}));

const app = createApp();

describe('online payment unavailable', () => {
  it('refuses RAZORPAY orders with 503 (no order, no reserved stock) while COD still works', async () => {
    const seller = await createUser('seller');
    const shopper = await createUser('user');
    const product = await createProduct(seller.user.id, { sizes: ['M'], stock: 5 });
    const addr = await request(app)
      .post('/api/v1/users/me/addresses')
      .set('Authorization', shopper.auth)
      .send({
        name: 'Asha',
        mobile: '9876543210',
        pincode: '560001',
        address: '12 MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
      })
      .expect(201);
    const addressId = addr.body.data[0].id as string;
    const addToBag = () =>
      request(app)
        .post('/api/v1/cart/items')
        .set('Authorization', shopper.auth)
        .send({ productId: product.id, size: 'M', quantity: 1 })
        .expect(200);
    const place = (paymentMethod: 'RAZORPAY' | 'COD') =>
      request(app)
        .post('/api/v1/orders')
        .set('Authorization', shopper.auth)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ addressId, paymentMethod });

    await addToBag();
    const online = await place('RAZORPAY').expect(503);
    expect(online.body.error.message).toMatch(/Cash on Delivery/);
    expect(await Order.countDocuments({ user: shopper.user.id })).toBe(0);
    expect((await Product.findById(product.id).lean())?.stock).toBe(5);

    await place('COD').expect(201);
  });
});
