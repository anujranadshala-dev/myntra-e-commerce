import { randomBytes } from 'node:crypto';
import { isValidObjectId, type QueryFilter, type SortOrder } from 'mongoose';
import { serializeDoc } from '../../lib/serialize.js';
import { ApiError } from '../../utils/ApiError.js';
import type { Role } from '../users/user.model.js';
import { Product, type ProductAttrs } from './product.model.js';
import type { CreateProductInput, ListProductsInput, UpdateProductInput } from './product.schema.js';

type ProductFilter = QueryFilter<ProductAttrs>;
type SortSpec = Record<string, SortOrder | { $meta: 'textScore' }>;

/** Turns validated query params into a Mongo filter. Every listing filter includes isActive:true (matches the partial indexes). */
export function buildProductFilter(q: ListProductsInput, { includeBrands = true } = {}): ProductFilter {
  const filter: ProductFilter = { isActive: true };

  if (q.search) filter.$text = { $search: q.search };
  if (q.category) filter.category = q.category;
  // Unisex items show up for both Men and Women.
  if (q.gender)
    filter.gender = q.gender === 'Men' || q.gender === 'Women' ? { $in: [q.gender, 'Unisex'] } : q.gender;
  if (includeBrands && q.brands?.length) filter.brand = { $in: q.brands };
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    filter.price = {
      ...(q.minPrice !== undefined ? { $gte: q.minPrice } : {}),
      ...(q.maxPrice !== undefined ? { $lte: q.maxPrice } : {}),
    };
  }
  if (q.discountMin) filter.discountPercentage = { $gte: q.discountMin };
  if (q.minRating) filter.rating = { $gte: q.minRating };
  return filter;
}

/**
 * `_id` is the final tiebreaker. Without a unique tiebreaker, pagination can repeat or skip items between pages.
 * Its direction must match how the index is walked: { price: 1, _id: 1 } read backwards gives { price: -1, _id: -1 }.
 * A mismatched direction (price: -1, _id: 1) can't use the index and forces an in-memory sort.
 */
export function buildSort(q: ListProductsInput): SortSpec {
  switch (q.sort) {
    case 'price-low-high':
      return { price: 1, _id: 1 };
    case 'price-high-low':
      return { price: -1, _id: -1 };
    case 'newest':
      return { createdAt: -1, _id: 1 };
    // Less common sorts: served by the filter index plus an in-memory sort of the matched set.
    // Add dedicated indexes if analytics show heavy use.
    case 'discount':
      return { discountPercentage: -1, _id: 1 };
    case 'rating':
      return { rating: -1, ratingsCount: -1, _id: 1 };
    case 'popularity':
      return { ratingsCount: -1, _id: 1 };
    case 'relevance':
    default:
      return q.search ? { score: { $meta: 'textScore' }, _id: 1 } : { ratingsCount: -1, _id: 1 };
  }
}

export async function listProducts(q: ListProductsInput) {
  const filter = buildProductFilter(q);
  const sort = buildSort(q);
  const projection = q.search ? { score: { $meta: 'textScore' } } : {};

  // Brand facet ignores the brand filter itself, so checking "Nike" doesn't make the other brands disappear.
  const facetFilter = buildProductFilter(q, { includeBrands: false });

  // Independent queries run in parallel: page of items, total count, brand facet.
  const [items, total, brands] = await Promise.all([
    Product.find(filter, projection)
      .sort(sort)
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .lean(),
    Product.countDocuments(filter),
    Product.aggregate<{ _id: string; count: number }>([
      { $match: facetFilter },
      { $group: { _id: '$brand', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 50 },
    ]),
  ]);

  return {
    items: items.map(item => {
      const { score: _score, ...doc } = item as typeof item & { score?: number };
      return serializeDoc(doc);
    }),
    meta: {
      page: q.page,
      limit: q.limit,
      total,
      totalPages: Math.ceil(total / q.limit),
      facets: { brands: brands.map(b => ({ name: b._id, count: b.count })) },
    },
  };
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Prefix suggestions over brands and sub-categories.
 * A simple version for now. Phase 4 replaces it with Atlas Search `autocomplete` (fuzzy, typo-tolerant).
 */
export async function suggest(q: string): Promise<string[]> {
  const prefix = new RegExp(`^${escapeRegex(q)}`, 'i');
  const [brands, subCategories] = await Promise.all([
    Product.distinct('brand', { isActive: true, brand: prefix }),
    Product.distinct('subCategory', { isActive: true, subCategory: prefix }),
  ]);
  return [...new Set([...brands, ...subCategories].filter(Boolean) as string[])].sort().slice(0, 8);
}

async function findActiveByIdOrSlug(idOrSlug: string) {
  const filter = isValidObjectId(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug.toLowerCase() };
  const product = await Product.findOne({ ...filter, isActive: true });
  if (!product) throw ApiError.notFound('Product not found');
  return product;
}

/** Seller dashboard: a seller sees their own products, an admin sees everything (uses the seller_newest index). */
export async function listMyProducts(actor: Actor, page: number, limit: number) {
  const filter = { isActive: true, ...(actor.role === 'admin' ? {} : { sellerId: actor.userId }) };
  const [items, total] = await Promise.all([
    Product.find(filter)
      .sort({ createdAt: -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);
  return {
    items: items.map(d => serializeDoc(d)),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function getProduct(idOrSlug: string) {
  return (await findActiveByIdOrSlug(idOrSlug)).toJSON();
}

export function slugify(brand: string, title: string) {
  const base = `${brand} ${title}`
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .slice(0, 80);
  return `${base}-${randomBytes(3).toString('hex')}`;
}

export async function createProduct(input: CreateProductInput, sellerId: string) {
  const product = await Product.create({ ...input, slug: slugify(input.brand, input.title), sellerId });
  return product.toJSON();
}

interface Actor {
  userId: string;
  role: Role;
}

/** Sellers can only modify their own products. Admins can modify any. */
async function findOwnedProduct(id: string, actor: Actor) {
  if (!isValidObjectId(id)) throw ApiError.notFound('Product not found');
  const product = await Product.findOne({ _id: id, isActive: true });
  if (!product) throw ApiError.notFound('Product not found');
  if (actor.role !== 'admin' && product.sellerId.toString() !== actor.userId) {
    throw ApiError.forbidden('You can only modify your own products');
  }
  return product;
}

export async function updateProduct(id: string, input: UpdateProductInput, actor: Actor) {
  const product = await findOwnedProduct(id, actor);
  product.set(input);
  await product.save(); // runs validators + discount hook (unlike findOneAndUpdate)
  return product.toJSON();
}

export async function deleteProduct(id: string, actor: Actor) {
  const product = await findOwnedProduct(id, actor);
  product.isActive = false;
  await product.save();
}
