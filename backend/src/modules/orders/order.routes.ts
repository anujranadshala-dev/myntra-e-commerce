import { Router } from 'express';
import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { AddressSchema } from '../auth/auth.schema.js';
import { ORDER_STATUSES, PAYMENT_METHODS, PAYMENT_STATUSES, type OrderStatus } from './order.model.js';
import * as orderService from './order.service.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const PlaceOrderBody = z
  .object({ addressId: objectId, paymentMethod: z.enum(PAYMENT_METHODS) })
  .openapi('PlaceOrderRequest');
const IdempotencyHeader = z
  .string()
  .regex(/^[\w-]{8,64}$/, 'Idempotency-Key must be 8-64 characters [A-Za-z0-9_-]')
  .optional();
export const VerifyPaymentBody = z
  .object({
    razorpay_order_id: z.string().min(1).max(100),
    razorpay_payment_id: z.string().min(1).max(100),
    razorpay_signature: z.string().min(1).max(200),
  })
  .openapi('VerifyPaymentRequest');
const OrderParams = z.object({ id: objectId });
const ListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(ORDER_STATUSES).optional(),
});
const AdminListQuery = ListQuery.extend({
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  q: z.string().trim().max(40).optional(),
});
const RefundBody = z
  .object({ reference: z.string().trim().max(100).optional() })
  .openapi('MarkRefundedRequest');
const StatusBody = z
  .object({ status: z.enum(ORDER_STATUSES), note: z.string().trim().max(200).optional() })
  .openapi('UpdateOrderStatusRequest');
const CancelBody = z.object({ reason: z.string().trim().max(200).optional() });

export const orderRouter = Router();
orderRouter.use(requireAuth);

orderRouter.post('/', validate({ body: PlaceOrderBody }), async (req, res) => {
  const key = IdempotencyHeader.safeParse(req.get('Idempotency-Key') ?? undefined);
  if (!key.success) {
    res.status(422).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: key.error.issues[0].message, requestId: String(req.id) },
    });
    return;
  }
  const result = await orderService.placeOrder(req.auth!.userId, req.body, key.data);
  // 201 for a new order, 200 when an idempotent retry returns the existing one.
  sendSuccess(res, { order: result.order, payment: result.payment }, result.replayed ? 200 : 201);
});

orderRouter.get('/', validate({ query: ListQuery }), async (req, res) => {
  const q = req.validatedQuery as z.infer<typeof ListQuery>;
  const { items, meta } = await orderService.listOrders(
    { userId: req.auth!.userId, status: q.status },
    q.page,
    q.limit,
  );
  sendSuccess(res, items, 200, meta);
});

orderRouter.get('/:id', validate({ params: OrderParams }), async (req, res) => {
  sendSuccess(res, await orderService.getOrder(req.auth!, String(req.params.id)));
});

orderRouter.post(
  '/:id/verify-payment',
  validate({ params: OrderParams, body: VerifyPaymentBody }),
  async (req, res) => {
    sendSuccess(res, await orderService.verifyPayment(req.auth!.userId, String(req.params.id), req.body));
  },
);

orderRouter.post('/:id/cancel', validate({ params: OrderParams, body: CancelBody }), async (req, res) => {
  sendSuccess(res, await orderService.cancelOrder(req.auth!, String(req.params.id), req.body.reason));
});

// ---------- admin ----------
export const adminOrderRouter = Router();
adminOrderRouter.use(requireAuth, requireRole('admin'));

adminOrderRouter.get('/', validate({ query: AdminListQuery }), async (req, res) => {
  const { page, limit, ...filter } = req.validatedQuery as z.infer<typeof AdminListQuery>;
  const { items, meta } = await orderService.listOrders(filter, page, limit);
  sendSuccess(res, items, 200, meta);
});

adminOrderRouter.get('/:id', validate({ params: OrderParams }), async (req, res) => {
  sendSuccess(res, await orderService.getAdminOrder(String(req.params.id)));
});

adminOrderRouter.post(
  '/:id/refund',
  validate({ params: OrderParams, body: RefundBody }),
  async (req, res) => {
    sendSuccess(res, await orderService.markRefunded(String(req.params.id), req.body.reference));
  },
);

adminOrderRouter.patch(
  '/:id/status',
  validate({ params: OrderParams, body: StatusBody }),
  async (req, res) => {
    const { status, note } = req.body as { status: OrderStatus; note?: string };
    sendSuccess(res, await orderService.updateStatus(String(req.params.id), status, note));
  },
);

// ---------- seller ----------
/** GET /seller/orders: orders that contain the seller's products, trimmed to their own line items. */
export const sellerOrderRouter = Router();
sellerOrderRouter.use(requireAuth, requireRole('seller', 'admin'));

sellerOrderRouter.get('/', validate({ query: ListQuery }), async (req, res) => {
  const q = req.validatedQuery as z.infer<typeof ListQuery>;
  const { items, meta } = await orderService.listSellerOrders(
    req.auth!.userId,
    { status: q.status },
    q.page,
    q.limit,
  );
  sendSuccess(res, items, 200, meta);
});

// ---------- OpenAPI ----------
const OrderSchema = z
  .object({
    id: z.string(),
    orderNumber: z.string().openapi({ example: 'MYN-M5X2K9AB-4F1A' }),
    userId: z.string(),
    items: z.array(
      z.object({
        productId: z.string(),
        title: z.string(),
        brand: z.string(),
        slug: z.string().optional(),
        image: z.string().optional(),
        size: z.string(),
        price: z.number(),
        originalPrice: z.number(),
        quantity: z.number(),
      }),
    ),
    shippingAddress: AddressSchema.omit({ id: true, isDefault: true }),
    pricing: z.object({
      totalMRP: z.number(),
      discountOnMRP: z.number(),
      subtotal: z.number(),
      couponCode: z.string().nullable(),
      couponDiscount: z.number(),
      deliveryFee: z.number(),
      totalAmount: z.number(),
    }),
    payment: z.object({
      method: z.enum(PAYMENT_METHODS),
      status: z.enum(PAYMENT_STATUSES),
      provider: z.string().optional(),
      providerOrderId: z.string().optional(),
      paymentId: z.string().optional(),
      paidAt: z.string().optional(),
    }),
    status: z.enum(ORDER_STATUSES),
    statusHistory: z.array(
      z.object({ status: z.enum(ORDER_STATUSES), at: z.string(), note: z.string().optional() }),
    ),
    paymentExpiresAt: z.string().optional(),
    estimatedDeliveryDate: z.string(),
    createdAt: z.string(),
  })
  .openapi('Order');

const PaymentInstructionsSchema = z
  .object({
    provider: z.enum(['razorpay', 'mock']),
    keyId: z.string(),
    providerOrderId: z.string(),
    amountPaise: z.number(),
    currency: z.literal('INR'),
  })
  .nullable()
  .openapi('PaymentInstructions');

const json = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });
const security = [{ bearerAuth: [] }];
const withPayment = successEnvelope(z.object({ order: OrderSchema, payment: PaymentInstructionsSchema }));

registry.registerPath({
  method: 'post',
  path: '/orders',
  tags: ['Orders'],
  summary: 'Checkout: create an order from the bag',
  description:
    'Prices are recomputed server-side. Stock is reserved in a transaction. Send an `Idempotency-Key` header so retries never create duplicate orders. For RAZORPAY, open the gateway with `payment` and then call verify-payment.',
  security,
  request: {
    body: json(PlaceOrderBody),
    headers: z.object({ 'Idempotency-Key': IdempotencyHeader }),
  },
  responses: {
    201: { description: 'Order created', ...json(withPayment) },
    200: { description: 'Idempotent replay: the existing order', ...json(withPayment) },
    409: errorResponse('OUT_OF_STOCK'),
    422: errorResponse('Empty bag / invalid address'),
  },
});
registry.registerPath({
  method: 'get',
  path: '/orders',
  tags: ['Orders'],
  summary: 'My orders (newest first)',
  security,
  request: { query: ListQuery },
  responses: { 200: { description: 'OK', ...json(successEnvelope(z.array(OrderSchema))) } },
});
registry.registerPath({
  method: 'get',
  path: '/orders/{id}',
  tags: ['Orders'],
  summary: 'One order (owner or admin), with payment instructions if still unpaid',
  security,
  request: { params: OrderParams },
  responses: { 200: { description: 'OK', ...json(withPayment) }, 404: errorResponse('Not found') },
});
registry.registerPath({
  method: 'post',
  path: '/orders/{id}/verify-payment',
  tags: ['Orders'],
  summary: 'Confirm an online payment (HMAC signature check)',
  security,
  request: { params: OrderParams, body: json(VerifyPaymentBody) },
  responses: {
    200: { description: 'Paid', ...json(successEnvelope(OrderSchema)) },
    400: errorResponse('PAYMENT_VERIFICATION_FAILED'),
    409: errorResponse('Order expired before payment'),
  },
});
registry.registerPath({
  method: 'post',
  path: '/orders/{id}/cancel',
  tags: ['Orders'],
  summary: 'Cancel (until shipped). Stock is released, paid orders are flagged for refund.',
  security,
  request: { params: OrderParams, body: json(CancelBody) },
  responses: {
    200: { description: 'Cancelled', ...json(successEnvelope(OrderSchema)) },
    409: errorResponse('Too late to cancel'),
  },
});
registry.registerPath({
  method: 'get',
  path: '/admin/orders',
  tags: ['Admin'],
  summary: 'All orders (admin): filter by status or payment status (e.g. REFUND_PENDING), search by number',
  security,
  request: { query: AdminListQuery },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(z.array(OrderSchema))) },
    403: errorResponse('Admins only'),
  },
});
registry.registerPath({
  method: 'patch',
  path: '/admin/orders/{id}/status',
  tags: ['Admin'],
  summary: 'Advance order status (state machine enforced)',
  security,
  request: { params: OrderParams, body: json(StatusBody) },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(OrderSchema)) },
    409: errorResponse('Invalid transition'),
  },
});

const SellerOrderSchema = z
  .object({
    id: z.string(),
    orderNumber: z.string(),
    status: z.enum(ORDER_STATUSES),
    payment: z.object({ method: z.enum(PAYMENT_METHODS), status: z.enum(PAYMENT_STATUSES) }),
    shipTo: z.object({
      name: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      pincode: z.string().optional(),
    }),
    items: z.array(
      z.object({
        productId: z.string(),
        title: z.string(),
        brand: z.string(),
        slug: z.string().optional(),
        image: z.string().optional(),
        size: z.string(),
        price: z.number(),
        quantity: z.number(),
      }),
    ),
    sellerTotal: z.number(),
    createdAt: z.string(),
  })
  .openapi('SellerOrder');

registry.registerPath({
  method: 'get',
  path: '/seller/orders',
  tags: ['Seller'],
  summary: "Orders containing my products (only my line items; buyer's phone and street are hidden)",
  security,
  request: { query: ListQuery },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(z.array(SellerOrderSchema))) },
    403: errorResponse('Sellers and admins only'),
  },
});
registry.registerPath({
  method: 'get',
  path: '/admin/orders/{id}',
  tags: ['Admin'],
  summary: 'One order with its buyer (name, email, mobile)',
  security,
  request: { params: OrderParams },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(OrderSchema)) },
    404: errorResponse('Not found'),
  },
});
registry.registerPath({
  method: 'post',
  path: '/admin/orders/{id}/refund',
  tags: ['Admin'],
  summary: 'Record that a cancelled paid order was refunded (REFUND_PENDING → REFUNDED)',
  security,
  request: { params: OrderParams, body: json(RefundBody) },
  responses: {
    200: { description: 'Refunded', ...json(successEnvelope(OrderSchema)) },
    409: errorResponse('No refund waiting'),
  },
});
