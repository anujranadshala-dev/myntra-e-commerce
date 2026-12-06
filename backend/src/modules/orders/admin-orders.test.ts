import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createUser } from '../../test/helpers.js';
import { Order } from './order.model.js';

const app = createApp();
type Ctx = Awaited<ReturnType<typeof createUser>>;
let admin: Ctx, seller: Ctx, shopper: Ctx;
let refundDue: string, refundNumber: string, unpaid: string;

beforeAll(async () => {
  [admin, seller, shopper] = await Promise.all([
    createUser('admin'),
    createUser('seller'),
    createUser('user'),
  ]);
  const base = {
    userId: shopper.user._id,
    items: [
      {
        productId: shopper.user._id,
        title: 'Kurta',
        brand: 'Biba',
        size: 'M',
        price: 1200,
        originalPrice: 2400,
        quantity: 1,
      },
    ],
    shippingAddress: {
      name: 'Asha',
      mobile: '9876543210',
      pincode: '560001',
      address: '12 MG Road',
      city: 'Bengaluru',
      state: 'KA',
    },
    pricing: { totalMRP: 2400, discountOnMRP: 1200, subtotal: 1200, totalAmount: 1200 },
    status: 'CANCELLED' as const,
    statusHistory: [],
  };
  refundNumber = `TEST-RF${Date.now()}`;
  const [a, b] = await Order.create([
    { ...base, orderNumber: refundNumber, payment: { method: 'RAZORPAY' as const, status: 'REFUND_PENDING' as const } },
    { ...base, orderNumber: `TEST-NR${Date.now()}`, payment: { method: 'COD' as const, status: 'CANCELLED' as const } },
  ]);
  refundDue = a.id;
  unpaid = b.id;
});

describe('admin orders: details and refunds', () => {
  it('lists refunds due and finds orders by number (case-insensitive)', async () => {
    const due = await request(app)
      .get('/api/v1/admin/orders?paymentStatus=REFUND_PENDING&limit=50')
      .set('Authorization', admin.auth);
    expect(due.body.data.map((o: { id: string }) => o.id)).toContain(refundDue);
    expect(
      due.body.data.every((o: { payment: { status: string } }) => o.payment.status === 'REFUND_PENDING'),
    ).toBe(true);

    const found = await request(app)
      .get(`/api/v1/admin/orders?q=${refundNumber.slice(5).toLowerCase()}`)
      .set('Authorization', admin.auth);
    expect(found.body.data.map((o: { id: string }) => o.id)).toEqual([refundDue]);
  });

  it('shows the full order with its buyer', async () => {
    const res = await request(app).get(`/api/v1/admin/orders/${refundDue}`).set('Authorization', admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.data.buyer).toMatchObject({ email: shopper.user.email, name: shopper.user.name });
    expect(res.body.data.shippingAddress.address).toBe('12 MG Road');
  });

  it('marks a refund once; a second attempt or an unpaid order is a 409', async () => {
    const ok = await request(app)
      .post(`/api/v1/admin/orders/${refundDue}/refund`)
      .set('Authorization', admin.auth)
      .send({ reference: 'rfnd_test_123' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.payment).toMatchObject({ status: 'REFUNDED', refundReference: 'rfnd_test_123' });
    expect(ok.body.data.payment.refundedAt).toBeDefined();

    const again = await request(app)
      .post(`/api/v1/admin/orders/${refundDue}/refund`)
      .set('Authorization', admin.auth)
      .send({});
    expect(again.status).toBe(409);
    const never = await request(app)
      .post(`/api/v1/admin/orders/${unpaid}/refund`)
      .set('Authorization', admin.auth)
      .send({});
    expect(never.status).toBe(409);
  });

  it('is admin-only', async () => {
    expect(
      (await request(app).get(`/api/v1/admin/orders/${refundDue}`).set('Authorization', seller.auth)).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(`/api/v1/admin/orders/${unpaid}/refund`)
          .set('Authorization', shopper.auth)
          .send({})
      ).status,
    ).toBe(403);
  });
});
