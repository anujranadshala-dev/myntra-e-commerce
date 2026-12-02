import { Router } from 'express';
import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { ProductSchema } from '../products/product.schema.js';
import { getOverview, getTrendingProducts } from './analytics.service.js';

const DAY = 86_400_000;
const MAX_RANGE_DAYS = 366;

/** `days=30` (last N days up to now) or an explicit `from`/`to`. Validated as a whole. */
export const RangeQuery = z
  .object({
    days: z.coerce.number().int().min(1).max(MAX_RANGE_DAYS).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  })
  .transform(q => {
    const to = q.to ?? new Date();
    const from = q.from ?? new Date(to.getTime() - (q.days ?? 30) * DAY);
    return { from, to };
  })
  .refine(r => r.from < r.to, { message: '`from` must be before `to`', path: ['from'] })
  .refine(r => r.to.getTime() - r.from.getTime() <= MAX_RANGE_DAYS * DAY, {
    message: `Range can be at most ${MAX_RANGE_DAYS} days`,
    path: ['from'],
  });

const TrendingQuery = z.object({
  days: z.coerce.number().int().min(1).max(90).default(7),
  limit: z.coerce.number().int().min(1).max(24).default(8),
});

export const analyticsRouter = Router();

/** Admin: whole store. */
analyticsRouter.get(
  '/admin/analytics/overview',
  requireAuth,
  requireRole('admin'),
  validate({ query: RangeQuery }),
  async (req, res) => {
    sendSuccess(res, await getOverview(req.validatedQuery as { from: Date; to: Date }));
  },
);

/** Seller: only their own products and line items. An admin can also view their own seller numbers. */
analyticsRouter.get(
  '/seller/analytics/overview',
  requireAuth,
  requireRole('seller', 'admin'),
  validate({ query: RangeQuery }),
  async (req, res) => {
    sendSuccess(
      res,
      await getOverview(req.validatedQuery as { from: Date; to: Date }, { sellerId: req.auth!.userId }),
    );
  },
);

/** Public storefront data. Short cache, since it's the same for everyone. */
analyticsRouter.get('/products/trending', validate({ query: TrendingQuery }), async (req, res) => {
  const { days, limit } = req.validatedQuery as z.infer<typeof TrendingQuery>;
  res.set('Cache-Control', 'public, max-age=300');
  sendSuccess(res, await getTrendingProducts(days, limit));
});

// ---------- OpenAPI ----------
const KpisSchema = z.object({
  orders: z.number(),
  cancelledOrders: z.number(),
  cancellationRate: z.number().openapi({ description: 'Percent, one decimal' }),
  gmv: z.number().openapi({ description: 'Value of non-cancelled orders' }),
  revenue: z.number().openapi({ description: 'Collected (payment PAID)' }),
  unitsSold: z.number(),
  avgOrderValue: z.number(),
});
const OverviewSchema = z
  .object({
    scope: z.enum(['store', 'seller']),
    range: z.object({ from: z.string(), to: z.string(), timezone: z.string() }),
    kpis: KpisSchema.extend({ newCustomers: z.number().nullable() }),
    previousKpis: KpisSchema,
    salesByDay: z.array(z.object({ date: z.string(), gmv: z.number(), orders: z.number() })),
    ordersByStatus: z.array(z.object({ status: z.string(), count: z.number() })),
    paymentMethods: z.array(z.object({ method: z.string(), orders: z.number(), gmv: z.number() })),
    topProducts: z.array(
      z.object({
        productId: z.string(),
        title: z.string(),
        brand: z.string(),
        image: z.string().optional(),
        slug: z.string().optional(),
        unitsSold: z.number(),
        revenue: z.number(),
      }),
    ),
    topBrands: z.array(z.object({ brand: z.string(), unitsSold: z.number(), revenue: z.number() })),
    lowStock: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        brand: z.string(),
        slug: z.string(),
        stock: z.number(),
        image: z.string().optional(),
      }),
    ),
  })
  .openapi('AnalyticsOverview');

const ok = {
  200: { description: 'OK', content: { 'application/json': { schema: successEnvelope(OverviewSchema) } } },
};
const queryDoc = z.object({
  days: z.number().int().optional().openapi({ example: 30 }),
  from: z.string().optional().openapi({ example: '2026-11-01' }),
  to: z.string().optional(),
});
for (const [path, summary, who] of [
  ['/admin/analytics/overview', 'Store analytics (aggregation pipelines, IST day buckets)', 'Admins only'],
  ['/seller/analytics/overview', "Seller analytics (the seller's own line items)", 'Sellers/admins only'],
] as const) {
  registry.registerPath({
    method: 'get',
    path,
    tags: ['Analytics'],
    summary,
    security: [{ bearerAuth: [] }],
    request: { query: queryDoc },
    responses: { ...ok, 403: errorResponse(who), 422: errorResponse('Invalid range') },
  });
}
registry.registerPath({
  method: 'get',
  path: '/products/trending',
  tags: ['Products'],
  summary: 'Best sellers by units over the last N days',
  request: { query: TrendingQuery },
  responses: {
    200: {
      description: 'OK',
      content: {
        'application/json': {
          schema: successEnvelope(z.array(ProductSchema.extend({ unitsSold: z.number() }))),
        },
      },
    },
  },
});
