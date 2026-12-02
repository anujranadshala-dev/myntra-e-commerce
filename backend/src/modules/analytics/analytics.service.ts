import { Types, type PipelineStage } from 'mongoose';
import { serializeDoc } from '../../lib/serialize.js';
import { Order } from '../orders/order.model.js';
import { Product } from '../products/product.model.js';
import { User } from '../users/user.model.js';

/** Business days roll over at midnight IST, not UTC (otherwise 5:30am IST orders land on "yesterday"). */
export const REPORTING_TZ = 'Asia/Kolkata';
const LOW_STOCK_THRESHOLD = 5;

/*
 * Metric definitions (documented because analytics without definitions is guesswork):
 *  - orders:     orders that left checkout (excludes PENDING_PAYMENT), including cancelled ones
 *  - gmv:        gross merchandise value, the total of non-cancelled orders (what customers committed to)
 *  - revenue:    money actually collected (payment.status = PAID; COD counts once delivered)
 *  - avgOrderValue: gmv / non-cancelled orders
 *  - cancellationRate: cancelled / orders
 *  - Seller scope: computed from the seller's own line items (price × qty). Order-level coupons and delivery
 *    fees are platform-level and not attributed to a seller.
 */

export interface Range {
  from: Date;
  to: Date;
}

export interface Kpis {
  orders: number;
  cancelledOrders: number;
  cancellationRate: number;
  gmv: number;
  revenue: number;
  unitsSold: number;
  avgOrderValue: number;
}

const NOT_CANCELLED = { $ne: ['$status', 'CANCELLED'] };
const dayBucket = { $dateTrunc: { date: '$createdAt', unit: 'day', timezone: REPORTING_TZ } };

/** The previous period of the same length, for "vs previous period" deltas. */
export const previousRange = ({ from, to }: Range): Range => ({
  from: new Date(from.getTime() - (to.getTime() - from.getTime())),
  to: from,
});

function finalizeKpis(raw?: Partial<Kpis> & { activeOrders?: number }): Kpis {
  const orders = raw?.orders ?? 0;
  const cancelled = raw?.cancelledOrders ?? 0;
  const active = raw?.activeOrders ?? 0;
  const gmv = raw?.gmv ?? 0;
  return {
    orders,
    cancelledOrders: cancelled,
    cancellationRate: orders ? Math.round((cancelled / orders) * 1000) / 10 : 0,
    gmv,
    revenue: raw?.revenue ?? 0,
    unitsSold: raw?.unitsSold ?? 0,
    avgOrderValue: active ? Math.round(gmv / active) : 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Admin (whole store): order-level money.
// ---------------------------------------------------------------------------------------------

const adminMatch = ({ from, to }: Range): PipelineStage.Match => ({
  // Served by the { createdAt: -1 } index on orders.
  $match: { createdAt: { $gte: from, $lt: to }, status: { $ne: 'PENDING_PAYMENT' } },
});

const adminKpiGroup: PipelineStage.Group = {
  $group: {
    _id: null,
    orders: { $sum: 1 },
    activeOrders: { $sum: { $cond: [NOT_CANCELLED, 1, 0] } },
    cancelledOrders: { $sum: { $cond: [NOT_CANCELLED, 0, 1] } },
    gmv: { $sum: { $cond: [NOT_CANCELLED, '$pricing.totalAmount', 0] } },
    revenue: { $sum: { $cond: [{ $eq: ['$payment.status', 'PAID'] }, '$pricing.totalAmount', 0] } },
    unitsSold: { $sum: { $cond: [NOT_CANCELLED, { $sum: '$items.quantity' }, 0] } },
  },
};

/** One round trip: $facet runs every breakdown over the same matched set. */
async function adminFacets(range: Range) {
  const [result] = await Order.aggregate<{
    kpis: (Partial<Kpis> & { activeOrders: number })[];
    byDay: { _id: Date; gmv: number; orders: number }[];
    byStatus: { _id: string; count: number }[];
    byPayment: { _id: string; orders: number; gmv: number }[];
    topProducts: {
      _id: Types.ObjectId;
      title: string;
      brand: string;
      image?: string;
      slug?: string;
      units: number;
      revenue: number;
    }[];
    topBrands: { _id: string; units: number; revenue: number }[];
  }>([
    adminMatch(range),
    {
      $facet: {
        kpis: [adminKpiGroup],
        byDay: [
          { $match: { status: { $ne: 'CANCELLED' } } },
          { $group: { _id: dayBucket, gmv: { $sum: '$pricing.totalAmount' }, orders: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ],
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { count: -1 } }],
        byPayment: [
          { $match: { status: { $ne: 'CANCELLED' } } },
          { $group: { _id: '$payment.method', orders: { $sum: 1 }, gmv: { $sum: '$pricing.totalAmount' } } },
        ],
        topProducts: [
          { $match: { status: { $ne: 'CANCELLED' } } },
          { $unwind: '$items' },
          {
            $group: {
              _id: '$items.productId',
              title: { $first: '$items.title' },
              brand: { $first: '$items.brand' },
              image: { $first: '$items.image' },
              slug: { $first: '$items.slug' },
              units: { $sum: '$items.quantity' },
              revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
            },
          },
          { $sort: { units: -1, revenue: -1 } },
          { $limit: 10 },
        ],
        topBrands: [
          { $match: { status: { $ne: 'CANCELLED' } } },
          { $unwind: '$items' },
          {
            $group: {
              _id: '$items.brand',
              units: { $sum: '$items.quantity' },
              revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
            },
          },
          { $sort: { revenue: -1 } },
          { $limit: 8 },
        ],
      },
    },
  ]);
  return result;
}

async function adminKpis(range: Range) {
  const [raw] = await Order.aggregate([adminMatch(range), adminKpiGroup]);
  return finalizeKpis(raw);
}

// ---------------------------------------------------------------------------------------------
// Seller: only their own line items (snapshot items.sellerId, multikey-indexed).
// ---------------------------------------------------------------------------------------------

const sellerLines = ({ from, to }: Range, sellerId: Types.ObjectId): PipelineStage[] => [
  // The first $match can use the { 'items.sellerId': 1, createdAt: -1 } index…
  {
    $match: {
      'items.sellerId': sellerId,
      createdAt: { $gte: from, $lt: to },
      status: { $ne: 'PENDING_PAYMENT' },
    },
  },
  { $unwind: '$items' },
  // …and after $unwind, drop other sellers' lines from mixed orders.
  { $match: { 'items.sellerId': sellerId } },
  {
    $addFields: {
      lineTotal: { $multiply: ['$items.price', '$items.quantity'] },
      active: NOT_CANCELLED,
    },
  },
];

const sellerKpiStages: PipelineStage[] = [
  {
    $group: {
      _id: '$_id', // one row per order first, so order counts aren't inflated by multi-line orders
      status: { $first: '$status' },
      paid: { $first: { $eq: ['$payment.status', 'PAID'] } },
      sales: { $sum: '$lineTotal' },
      units: { $sum: '$items.quantity' },
    },
  },
  {
    $group: {
      _id: null,
      orders: { $sum: 1 },
      activeOrders: { $sum: { $cond: [{ $ne: ['$status', 'CANCELLED'] }, 1, 0] } },
      cancelledOrders: { $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 1, 0] } },
      gmv: { $sum: { $cond: [{ $ne: ['$status', 'CANCELLED'] }, '$sales', 0] } },
      revenue: { $sum: { $cond: ['$paid', '$sales', 0] } },
      unitsSold: { $sum: { $cond: [{ $ne: ['$status', 'CANCELLED'] }, '$units', 0] } },
    },
  },
];

async function sellerFacets(range: Range, sellerId: Types.ObjectId) {
  const [result] = await Order.aggregate([
    ...sellerLines(range, sellerId),
    {
      $facet: {
        kpis: sellerKpiStages as PipelineStage.FacetPipelineStage[],
        byDay: [
          { $match: { active: true } },
          { $group: { _id: dayBucket, gmv: { $sum: '$lineTotal' }, orderIds: { $addToSet: '$_id' } } },
          { $project: { gmv: 1, orders: { $size: '$orderIds' } } },
          { $sort: { _id: 1 } },
        ],
        byStatus: [
          { $group: { _id: '$_id', status: { $first: '$status' } } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ],
        byPayment: [
          { $match: { active: true } },
          {
            $group: { _id: '$payment.method', orderIds: { $addToSet: '$_id' }, gmv: { $sum: '$lineTotal' } },
          },
          { $project: { gmv: 1, orders: { $size: '$orderIds' } } },
        ],
        topProducts: [
          { $match: { active: true } },
          {
            $group: {
              _id: '$items.productId',
              title: { $first: '$items.title' },
              brand: { $first: '$items.brand' },
              image: { $first: '$items.image' },
              slug: { $first: '$items.slug' },
              units: { $sum: '$items.quantity' },
              revenue: { $sum: '$lineTotal' },
            },
          },
          { $sort: { units: -1, revenue: -1 } },
          { $limit: 10 },
        ],
        topBrands: [
          { $match: { active: true } },
          {
            $group: {
              _id: '$items.brand',
              units: { $sum: '$items.quantity' },
              revenue: { $sum: '$lineTotal' },
            },
          },
          { $sort: { revenue: -1 } },
          { $limit: 8 },
        ],
      },
    },
  ]);
  return result as Awaited<ReturnType<typeof adminFacets>>;
}

async function sellerKpis(range: Range, sellerId: Types.ObjectId) {
  const [raw] = await Order.aggregate([...sellerLines(range, sellerId), ...sellerKpiStages]);
  return finalizeKpis(raw);
}

// ---------------------------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------------------------

/** Every calendar day in the range (IST), so the chart shows zero-sale days instead of skipping them. */
function fillDays(range: Range, rows: { _id: Date; gmv: number; orders: number }[]) {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: REPORTING_TZ }); // yyyy-mm-dd
  const byKey = new Map(rows.map(r => [fmt.format(r._id), r]));
  const out: { date: string; gmv: number; orders: number }[] = [];
  const seen = new Set<string>();
  for (let t = range.from.getTime(); t < range.to.getTime(); t += 86_400_000) {
    const key = fmt.format(new Date(t));
    if (seen.has(key)) continue;
    seen.add(key);
    const row = byKey.get(key);
    out.push({ date: key, gmv: row?.gmv ?? 0, orders: row?.orders ?? 0 });
  }
  return out;
}

async function lowStock(sellerId?: Types.ObjectId) {
  // Uses the partial index { stock: 1 } WHERE isActive AND stock <= 10 (see product.model.ts).
  const products = await Product.find({
    isActive: true,
    stock: { $lte: LOW_STOCK_THRESHOLD },
    ...(sellerId ? { sellerId } : {}),
  })
    .sort({ stock: 1 })
    .limit(10)
    .select('title brand slug stock images')
    .lean();
  return products.map(p => ({
    id: p._id.toString(),
    title: p.title,
    brand: p.brand,
    slug: p.slug,
    stock: p.stock,
    image: p.images[0],
  }));
}

export async function getOverview(range: Range, scope: { sellerId?: string } = {}) {
  const sellerId = scope.sellerId ? new Types.ObjectId(scope.sellerId) : undefined;
  const prev = previousRange(range);

  const [facets, previousKpis, low, newCustomers] = await Promise.all([
    sellerId ? sellerFacets(range, sellerId) : adminFacets(range),
    sellerId ? sellerKpis(prev, sellerId) : adminKpis(prev),
    lowStock(sellerId),
    sellerId
      ? Promise.resolve(null)
      : User.countDocuments({ role: 'user', createdAt: { $gte: range.from, $lt: range.to } }),
  ]);

  return {
    scope: sellerId ? 'seller' : 'store',
    range: { from: range.from.toISOString(), to: range.to.toISOString(), timezone: REPORTING_TZ },
    kpis: { ...finalizeKpis(facets?.kpis[0]), newCustomers },
    previousKpis,
    salesByDay: fillDays(range, facets?.byDay ?? []),
    ordersByStatus: (facets?.byStatus ?? []).map(s => ({ status: s._id, count: s.count })),
    paymentMethods: (facets?.byPayment ?? []).map(p => ({ method: p._id, orders: p.orders, gmv: p.gmv })),
    topProducts: (facets?.topProducts ?? []).map(p => ({
      productId: p._id.toString(),
      title: p.title,
      brand: p.brand,
      image: p.image,
      slug: p.slug,
      unitsSold: p.units,
      revenue: p.revenue,
    })),
    topBrands: (facets?.topBrands ?? []).map(b => ({ brand: b._id, unitsSold: b.units, revenue: b.revenue })),
    lowStock: low,
  };
}

/** "Trending now": best sellers by units over the last N days (powers the storefront strip and the Phase 5 chatbot). */
export async function getTrendingProducts(days: number, limit: number) {
  const since = new Date(Date.now() - days * 86_400_000);
  const ranked = await Order.aggregate<{ _id: Types.ObjectId; units: number }>([
    { $match: { createdAt: { $gte: since }, status: { $nin: ['PENDING_PAYMENT', 'CANCELLED'] } } },
    { $unwind: '$items' },
    { $group: { _id: '$items.productId', units: { $sum: '$items.quantity' } } },
    { $sort: { units: -1 } },
    { $limit: limit * 2 }, // headroom for products deactivated since
  ]);
  const products = await Product.find({ _id: { $in: ranked.map(r => r._id) }, isActive: true }).lean();
  const byId = new Map(products.map(p => [p._id.toString(), p]));
  return ranked
    .map(r => {
      const p = byId.get(r._id.toString());
      return p ? { ...serializeDoc<Record<string, unknown>>(p), unitsSold: r.units } : null;
    })
    .filter(Boolean)
    .slice(0, limit);
}
