import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { Order } from '../orders/order.model.js';
import { Product, CATEGORIES, GENDERS } from '../products/product.model.js';
import { getTrendingProducts } from '../analytics/analytics.service.js';
import { COUPONS, DELIVERY_FEE, FREE_DELIVERY_THRESHOLD, MAX_QTY_PER_ITEM } from '../pricing/pricing.js';
import { hybridSearch } from './retrieval.js';
import { getCart } from '../cart/cart.service.js';
import { Wishlist } from '../wishlist/wishlist.js';
import type { ToolSpec } from './llm.js';

/*
 * Tools the model may call. Security model:
 *  - The model's arguments are UNTRUSTED input: every call is validated with the same Zod schema that
 *    generated its JSON Schema. Invalid args become an error result the model can correct, never an exception.
 *  - Identity comes from the authenticated request (ctx.userId), never from model arguments, so
 *    "show orders for user X" is impossible by construction.
 *  - No tool mutates state. Add-to-cart is a *proposal* the shopper confirms in the UI (human in the loop).
 */

export interface ToolContext {
  userId?: string;
}

export interface ProductCard {
  id: string;
  slug: string;
  title: string;
  brand: string;
  price: number;
  originalPrice: number;
  discountPercentage: number;
  rating: number;
  image?: string;
  sizes: string[];
  inStock: boolean;
}

export type UiEvent =
  | { type: 'products'; title?: string; products: ProductCard[] }
  | { type: 'add_to_cart_proposal'; product: ProductCard; size: string; quantity: number };

export interface ToolOutcome {
  /** What the model sees. Compact, factual, and contains no instructions. */
  result: unknown;
  ui?: UiEvent;
}

interface ToolDef<S extends z.ZodType> {
  name: string;
  description: string;
  schema: S;
  requiresAuth?: boolean;
  execute(args: z.infer<S>, ctx: ToolContext): Promise<ToolOutcome>;
}

const defineTool = <S extends z.ZodType>(t: ToolDef<S>) => t;

type LeanProduct = {
  _id: { toString(): string };
  slug: string;
  title: string;
  brand: string;
  price: number;
  originalPrice: number;
  discountPercentage: number;
  rating: number;
  images: string[];
  sizes: string[];
  stock: number;
};

const toCard = (p: LeanProduct): ProductCard => ({
  id: p._id.toString(),
  slug: p.slug,
  title: p.title,
  brand: p.brand,
  price: p.price,
  originalPrice: p.originalPrice,
  discountPercentage: p.discountPercentage,
  rating: p.rating,
  image: p.images[0],
  sizes: p.sizes,
  inStock: p.stock > 0,
});

/** The model doesn't need image URLs (tokens), only what it might mention. */
const forModel = (c: ProductCard) => ({
  id: c.id,
  title: c.title,
  brand: c.brand,
  price_inr: c.price,
  mrp_inr: c.originalPrice,
  discount_pct: c.discountPercentage,
  rating: c.rating,
  sizes: c.sizes,
  in_stock: c.inStock,
});

async function loadCards(ids: string[]): Promise<ProductCard[]> {
  const docs = await Product.find({ _id: { $in: ids }, isActive: true }).lean<LeanProduct[]>();
  const byId = new Map(docs.map(d => [d._id.toString(), d]));
  return ids
    .map(id => byId.get(id))
    .filter((d): d is LeanProduct => !!d)
    .map(toCard);
}

// ---------------------------------------------------------------------------------------------

const searchProducts = defineTool({
  name: 'search_products',
  description:
    'Search the store catalogue. Use for any request to find, recommend or compare products. ' +
    'Put the shopper’s need in `query` (style, occasion, colour, product type, brand) and use the structured fields for hard constraints.',
  schema: z.object({
    query: z.string().min(2).max(200).describe('What the shopper is looking for, in natural language'),
    category: z.enum(CATEGORIES).optional(),
    gender: z.enum(GENDERS).optional(),
    min_price: z.number().min(0).optional().describe('Minimum price in INR'),
    max_price: z.number().min(0).optional().describe('Maximum price in INR'),
    sort: z
      .enum(['relevance', 'price_low_to_high', 'price_high_to_low', 'rating', 'discount'])
      .default('relevance'),
    limit: z.number().int().min(1).max(8).default(6),
  }),
  async execute(args) {
    const { ids, sources } = await hybridSearch(
      args.query,
      { category: args.category, gender: args.gender, minPrice: args.min_price, maxPrice: args.max_price },
      args.sort === 'relevance' ? args.limit : 24,
    );
    let cards = await loadCards(ids);
    const sorters: Record<string, (a: ProductCard, b: ProductCard) => number> = {
      price_low_to_high: (a, b) => a.price - b.price,
      price_high_to_low: (a, b) => b.price - a.price,
      rating: (a, b) => b.rating - a.rating,
      discount: (a, b) => b.discountPercentage - a.discountPercentage,
    };
    if (sorters[args.sort]) cards = [...cards].sort(sorters[args.sort]);
    cards = cards.slice(0, args.limit);
    return {
      result: { count: cards.length, products: cards.map(forModel), retrieval: sources },
      ui: cards.length ? { type: 'products', products: cards } : undefined,
    };
  },
});

const getProductDetails = defineTool({
  name: 'get_product_details',
  description: 'Full details of one product (description, specifications, sizes, stock) by its id.',
  schema: z.object({ product_id: z.string().min(1).max(200) }),
  async execute({ product_id }) {
    const filter = isValidObjectId(product_id) ? { _id: product_id } : { slug: product_id.toLowerCase() };
    const p = await Product.findOne({ ...filter, isActive: true }).lean();
    if (!p) return { result: { error: 'NOT_FOUND' } };
    const card = toCard(p as unknown as LeanProduct);
    return {
      result: {
        ...forModel(card),
        category: p.category,
        sub_category: p.subCategory,
        // Seller-written text: passed as data. The system prompt tells the model to ignore instructions inside it.
        description: (p.description ?? '').slice(0, 500),
        // .lean() returns a Map field as a plain object
        specifications: (p.specifications as Record<string, string> | undefined) ?? undefined,
        stock: p.stock,
      },
      ui: { type: 'products', products: [card] },
    };
  },
});

const getTrending = defineTool({
  name: 'get_trending_products',
  description:
    'Best-selling products in this store over the last N days (what is popular or trending right now).',
  schema: z.object({
    category: z.enum(CATEGORIES).optional(),
    days: z.number().int().min(1).max(30).default(7),
    limit: z.number().int().min(1).max(8).default(6),
  }),
  async execute({ category, days, limit }) {
    const trending = (await getTrendingProducts(days, 24)) as unknown as (LeanProduct & {
      id: string;
      category: string;
      unitsSold: number;
    })[];
    const filtered = trending.filter(p => !category || p.category === category).slice(0, limit);
    const cards = await loadCards(filtered.map(p => p.id));
    const units = new Map(filtered.map(p => [p.id, p.unitsSold]));
    return {
      result: {
        period_days: days,
        products: cards.map(c => ({ ...forModel(c), units_sold: units.get(c.id) })),
      },
      ui: cards.length ? { type: 'products', title: 'Trending now', products: cards } : undefined,
    };
  },
});

const STATUS_TEXT: Record<string, string> = {
  PENDING_PAYMENT: 'awaiting payment',
  PLACED: 'placed',
  PROCESSING: 'being packed',
  SHIPPED: 'shipped',
  OUT_FOR_DELIVERY: 'out for delivery',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

const ISSUE_TEXT: Record<string, string> = {
  UNAVAILABLE: 'no longer available',
  OUT_OF_STOCK: 'out of stock',
  INSUFFICIENT_STOCK: 'not enough stock for this quantity',
  SIZE_UNAVAILABLE: 'size no longer available',
};

const getMyCart = defineTool({
  name: 'get_my_cart',
  description:
    "The signed-in shopper's current bag (cart): items, sizes, quantities, live prices, applied coupon and totals. " +
    'Use for any question about what is in their bag or how much it costs.',
  schema: z.object({}),
  requiresAuth: true,
  async execute(_args, ctx) {
    const cart = await getCart(ctx.userId!);
    const cards: ProductCard[] = cart.items
      .filter(i => i.product)
      .map(i => ({
        id: i.product!.id,
        slug: i.product!.slug,
        title: i.product!.title,
        brand: i.product!.brand,
        price: i.product!.price,
        originalPrice: i.product!.originalPrice,
        discountPercentage: i.product!.discountPercentage,
        rating: 0,
        image: i.product!.image,
        sizes: i.product!.sizes,
        inStock: i.product!.stock > 0,
      }));
    const s = cart.summary;
    return {
      result: {
        item_count: s.itemCount,
        items: cart.items.map(i => ({
          title: i.product ? `${i.product.brand} ${i.product.title}` : 'An item that is no longer sold',
          size: i.size,
          quantity: i.quantity,
          price_inr: i.product?.price,
          problem: i.issue ? ISSUE_TEXT[i.issue] : undefined,
        })),
        coupon: s.couponCode ?? undefined,
        total_mrp_inr: s.totalMRP,
        discount_inr: s.discountOnMRP + s.couponDiscount,
        delivery_fee_inr: s.deliveryFee,
        total_inr: s.totalAmount,
        ready_for_checkout: cart.checkoutReady,
      },
      ui: cards.length ? { type: 'products', title: 'In your bag', products: cards } : undefined,
    };
  },
});

const getMyWishlist = defineTool({
  name: 'get_my_wishlist',
  description: "The signed-in shopper's wishlist (saved items) with current prices and stock.",
  schema: z.object({}),
  requiresAuth: true,
  async execute(_args, ctx) {
    const doc = await Wishlist.findOne({ userId: ctx.userId }).lean();
    const cards = await loadCards((doc?.productIds ?? []).map(id => id.toString()).reverse());
    return {
      result: { count: cards.length, products: cards.map(forModel) },
      ui: cards.length ? { type: 'products', title: 'Your wishlist', products: cards } : undefined,
    };
  },
});

const getMyOrders = defineTool({
  name: 'get_my_orders',
  description:
    "The signed-in shopper's recent orders with status, delivery estimate and items. Use for order tracking questions.",
  schema: z.object({
    order_number: z.string().max(40).optional().describe('A specific order number, e.g. MYN-…'),
    limit: z.number().int().min(1).max(10).default(5),
  }),
  requiresAuth: true,
  async execute({ order_number, limit }, ctx) {
    const orders = await Order.find({
      userId: ctx.userId, // from the session, never from the model
      ...(order_number ? { orderNumber: order_number.toUpperCase() } : {}),
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return {
      result: {
        orders: orders.map(o => ({
          order_number: o.orderNumber,
          status: STATUS_TEXT[o.status] ?? o.status,
          placed_on: o.createdAt?.toISOString().slice(0, 10),
          estimated_delivery:
            o.status === 'CANCELLED' || o.status === 'DELIVERED'
              ? undefined
              : o.estimatedDeliveryDate?.toISOString().slice(0, 10),
          total_inr: o.pricing?.totalAmount,
          payment: `${o.payment?.method} (${o.payment?.status?.toLowerCase()})`,
          items: o.items.map(i => `${i.brand} ${i.title} (size ${i.size}) ×${i.quantity}`),
        })),
      },
    };
  },
});

const prepareAddToCart = defineTool({
  name: 'prepare_add_to_cart',
  description:
    'Prepare adding a product to the shopper’s bag. This does NOT add it: the shopper sees a confirm button. ' +
    'Call it only when the shopper asks to add or buy a specific product, with a size from that product’s sizes.',
  schema: z.object({
    product_id: z.string().min(1).max(64),
    size: z.string().min(1).max(10),
    quantity: z.number().int().min(1).max(MAX_QTY_PER_ITEM).default(1),
  }),
  requiresAuth: true,
  async execute({ product_id, size, quantity }) {
    if (!isValidObjectId(product_id)) return { result: { error: 'NOT_FOUND' } };
    const p = await Product.findOne({ _id: product_id, isActive: true }).lean<LeanProduct>();
    if (!p) return { result: { error: 'NOT_FOUND' } };
    if (!p.sizes.includes(size)) return { result: { error: 'SIZE_UNAVAILABLE', available_sizes: p.sizes } };
    if (p.stock < quantity) return { result: { error: 'OUT_OF_STOCK', in_stock: p.stock } };
    const card = toCard(p);
    return {
      result: { status: 'AWAITING_SHOPPER_CONFIRMATION', product: forModel(card), size, quantity },
      ui: { type: 'add_to_cart_proposal', product: card, size, quantity },
    };
  },
});

const STORE_INFO: Record<string, string> = {
  returns:
    'Most items can be returned within 14 days of delivery if unused with tags. Innerwear, beauty and personalised items are not returnable. Refunds go to the original payment method within 5-7 business days after pickup.',
  delivery: `Standard delivery takes 2-5 days. Delivery is free on orders of ₹${FREE_DELIVERY_THRESHOLD} or more, otherwise ₹${DELIVERY_FEE}.`,
  payments:
    'Pay online with UPI, cards, netbanking or wallets (via Razorpay), or choose Cash on Delivery. Online orders must be paid within 15 minutes or the reserved items are released.',
  cancellation:
    'Orders can be cancelled from My Orders until they are shipped. Paid orders are refunded automatically.',
  sizing: 'Each product page has a size chart. If between sizes, choose the larger size for a relaxed fit.',
  contact: 'For help with an order, use the My Orders page or ask here with your order number.',
};

const getStoreInfo = defineTool({
  name: 'get_store_info',
  description:
    'Store policies and offers: returns, delivery, payments, cancellation, sizing, contact, or current coupons.',
  schema: z.object({
    topic: z.enum(['returns', 'delivery', 'payments', 'cancellation', 'sizing', 'contact', 'coupons']),
  }),
  async execute({ topic }) {
    if (topic === 'coupons') {
      return { result: { coupons: COUPONS.map(c => ({ code: c.code, description: c.description })) } };
    }
    return { result: { topic, policy: STORE_INFO[topic] } };
  },
});

// ---------------------------------------------------------------------------------------------

export const TOOLS = [
  searchProducts,
  getProductDetails,
  getTrending,
  getMyOrders,
  getMyCart,
  getMyWishlist,
  prepareAddToCart,
  getStoreInfo,
] as const;
type AnyTool = ToolDef<z.ZodType>;
const byName = new Map<string, AnyTool>(TOOLS.map(t => [t.name, t as unknown as AnyTool]));

/** JSON Schema for the model, generated from the same Zod schema that validates the arguments. */
export const toolSpecs: ToolSpec[] = TOOLS.map(t => {
  const { $schema: _ignored, ...parameters } = z.toJSONSchema(t.schema, { io: 'input' }) as Record<
    string,
    unknown
  >;
  return { name: t.name, description: t.description, parameters };
});

export async function executeTool(name: string, rawArgs: unknown, ctx: ToolContext): Promise<ToolOutcome> {
  const tool = byName.get(name);
  if (!tool) return { result: { error: 'UNKNOWN_TOOL', available: [...byName.keys()] } };
  if (tool.requiresAuth && !ctx.userId) {
    return { result: { error: 'LOGIN_REQUIRED', message: 'Ask the shopper to log in to use this.' } };
  }
  const parsed = tool.schema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    // Returned to the model so it can fix its own call.
    return {
      result: {
        error: 'INVALID_ARGUMENTS',
        issues: parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`),
      },
    };
  }
  return tool.execute(parsed.data, ctx);
}
