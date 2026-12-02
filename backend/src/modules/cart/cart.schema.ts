import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';
import { COUPONS, MAX_QTY_PER_ITEM } from '../pricing/pricing.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const AddItemBody = z
  .object({
    productId: objectId,
    size: z.string().trim().min(1).max(10),
    quantity: z.number().int().min(1).max(MAX_QTY_PER_ITEM).default(1),
  })
  .openapi('AddCartItemRequest');
export const UpdateItemBody = z
  .object({ quantity: z.number().int().min(1).max(MAX_QTY_PER_ITEM) })
  .openapi('UpdateCartItemRequest');
export const ItemParams = z.object({ itemId: objectId });
export const CouponBody = z.object({ code: z.string().trim().min(1).max(30) }).openapi('ApplyCouponRequest');

export const PriceSummarySchema = z
  .object({
    itemCount: z.number(),
    totalMRP: z.number(),
    discountOnMRP: z.number(),
    subtotal: z.number(),
    couponCode: z.string().nullable(),
    couponDiscount: z.number(),
    couponMessage: z.string().nullable(),
    deliveryFee: z.number(),
    totalAmount: z.number(),
  })
  .openapi('PriceSummary');

export const CartSchema = z
  .object({
    items: z.array(
      z.object({
        id: z.string(),
        productId: z.string(),
        size: z.string(),
        quantity: z.number(),
        issue: z.enum(['UNAVAILABLE', 'OUT_OF_STOCK', 'INSUFFICIENT_STOCK', 'SIZE_UNAVAILABLE']).nullable(),
        product: z
          .object({
            id: z.string(),
            slug: z.string(),
            title: z.string(),
            brand: z.string(),
            image: z.string(),
            price: z.number(),
            originalPrice: z.number(),
            discountPercentage: z.number(),
            sizes: z.array(z.string()),
            stock: z.number(),
          })
          .nullable(),
      }),
    ),
    summary: PriceSummarySchema,
    checkoutReady: z.boolean(),
  })
  .openapi('Cart');

export const CouponSchema = z
  .object({
    code: z.string(),
    description: z.string(),
    type: z.enum(['flat', 'percent']),
    value: z.number(),
    minOrderValue: z.number(),
    maxDiscount: z.number().optional(),
  })
  .openapi('Coupon');

// ---------- OpenAPI ----------
const json = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });
const auth = [{ bearerAuth: [] }];
const cartResponse = { 200: { description: 'The updated cart', ...json(successEnvelope(CartSchema)) } };

registry.registerPath({
  method: 'get',
  path: '/cart',
  tags: ['Cart'],
  summary: 'Current cart with live prices',
  security: auth,
  responses: cartResponse,
});
registry.registerPath({
  method: 'post',
  path: '/cart/items',
  tags: ['Cart'],
  summary: 'Add an item (merges with an existing line of the same size)',
  security: auth,
  request: { body: json(AddItemBody) },
  responses: { ...cartResponse, 404: errorResponse('Product not found'), 409: errorResponse('OUT_OF_STOCK') },
});
registry.registerPath({
  method: 'patch',
  path: '/cart/items/{itemId}',
  tags: ['Cart'],
  summary: 'Change quantity',
  security: auth,
  request: { params: ItemParams, body: json(UpdateItemBody) },
  responses: { ...cartResponse, 409: errorResponse('OUT_OF_STOCK') },
});
registry.registerPath({
  method: 'delete',
  path: '/cart/items/{itemId}',
  tags: ['Cart'],
  summary: 'Remove a line',
  security: auth,
  request: { params: ItemParams },
  responses: cartResponse,
});
registry.registerPath({
  method: 'delete',
  path: '/cart',
  tags: ['Cart'],
  summary: 'Empty the cart',
  security: auth,
  responses: cartResponse,
});
registry.registerPath({
  method: 'post',
  path: '/cart/coupon',
  tags: ['Cart'],
  summary: 'Apply a coupon',
  security: auth,
  request: { body: json(CouponBody) },
  responses: { ...cartResponse, 422: errorResponse('Invalid code or minimum order not met') },
});
registry.registerPath({
  method: 'delete',
  path: '/cart/coupon',
  tags: ['Cart'],
  summary: 'Remove the coupon',
  security: auth,
  responses: cartResponse,
});
registry.registerPath({
  method: 'get',
  path: '/coupons',
  tags: ['Cart'],
  summary: 'Available coupons',
  responses: { 200: { description: 'OK', ...json(successEnvelope(z.array(CouponSchema))) } },
});

export const AVAILABLE_COUPONS = COUPONS;
