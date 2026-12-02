import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { jsonTransform } from '../../lib/serialize.js';

export const CATEGORIES = ['Men', 'Women', 'Kids', 'Home & Living', 'Beauty', 'Footwear'] as const;
export const GENDERS = ['Men', 'Women', 'Unisex', 'Kids'] as const;

const productSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    brand: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    category: { type: String, enum: CATEGORIES, required: true },
    gender: { type: String, enum: GENDERS },
    subCategory: { type: String, trim: true, maxlength: 60 },
    images: {
      type: [String],
      validate: [(v: string[]) => v.length > 0 && v.length <= 8, 'Provide 1-8 images'],
    },
    price: { type: Number, required: true, min: 1 },
    originalPrice: { type: Number, required: true, min: 1 },
    // Derived from price/originalPrice in a hook. Stored (not computed at query time) so it can be filtered and sorted with an index.
    discountPercentage: { type: Number, min: 0, max: 99, default: 0 },
    sizes: { type: [String], default: [] },
    stock: { type: Number, min: 0, default: 0 },
    rating: { type: Number, min: 0, max: 5, default: 0 },
    ratingsCount: { type: Number, min: 0, default: 0 },
    isNewArrival: { type: Boolean, default: false },
    isTrending: { type: Boolean, default: false },
    tags: { type: [String], default: [] },
    specifications: { type: Map, of: String },
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // Semantic-search vector (Gemini embedding). select:false keeps 768 floats out of every normal query.
    embedding: { type: [Number], select: false, default: undefined },
    /** Hash of the text that was embedded. The embed script only re-embeds products whose text changed. */
    embeddingHash: { type: String, select: false },
    // Soft delete: orders keep referring to products that are no longer sold.
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: jsonTransform },
);

productSchema.pre<ProductDocument>('validate', function () {
  if (this.originalPrice < this.price) {
    this.invalidate('originalPrice', 'Original price (MRP) cannot be lower than the selling price');
  }
  this.discountPercentage = Math.round(((this.originalPrice - this.price) / this.originalPrice) * 100);
});

/*
 * ---------------------------------------------------------------------------------------------
 * Indexes. Each one exists for a specific query in product.service.ts.
 *
 * Compound index field order follows the ESR rule: Equality → Sort → Range.
 *   e.g. "category = Men, sort by price, price <= 2000" → { category: 1, price: 1 }
 *   (price serves as both the sort key and the range key, so one index covers both).
 *
 * Each listing index ends with _id. The service always adds _id as a sort tiebreaker (stable pagination),
 * and if the index didn't contain it MongoDB would fall back to an in-memory SORT stage.
 * (A test asserts this with explain().)
 *
 * The listing indexes are PARTIAL (isActive: true). Deleted products never enter them,
 * so they stay smaller, and every public query already filters on isActive: true.
 * ---------------------------------------------------------------------------------------------
 */
const activeOnly = { partialFilterExpression: { isActive: true } };

// Category page sorted/filtered by price (the most common browse path).
productSchema.index({ category: 1, price: 1, _id: 1 }, { ...activeOnly, name: 'category_price' });
// Category page sorted by popularity (the default "relevance" order).
productSchema.index(
  { category: 1, ratingsCount: -1, _id: 1 },
  { ...activeOnly, name: 'category_popularity' },
);
// Brand filter (brand pages, brand chips) with price sort/range.
productSchema.index({ brand: 1, price: 1, _id: 1 }, { ...activeOnly, name: 'brand_price' });
// "New arrivals" and the default listing with no category selected.
productSchema.index({ createdAt: -1, _id: 1 }, { ...activeOnly, name: 'newest' });
productSchema.index({ ratingsCount: -1, _id: 1 }, { ...activeOnly, name: 'popularity' });
// Full-text search with weighted relevance (title matters most). Replaced by Atlas Search in Phase 4.
productSchema.index(
  { title: 'text', brand: 'text', tags: 'text', subCategory: 'text', description: 'text' },
  {
    name: 'product_text',
    weights: { title: 10, brand: 8, subCategory: 5, tags: 3, description: 1 },
    default_language: 'english',
  },
);
// Low-stock alerts: a PARTIAL index containing only active products with stock <= 10.
// It stays tiny however large the catalogue grows, and queries with stock <= 5 can use it.
productSchema.index(
  { stock: 1 },
  { name: 'low_stock', partialFilterExpression: { isActive: true, stock: { $lte: 10 } } },
);
// Seller dashboard: "my products, newest first".
productSchema.index({ sellerId: 1, createdAt: -1 }, { name: 'seller_newest' });

export type ProductAttrs = InferSchemaType<typeof productSchema>;
export type ProductDocument = HydratedDocument<ProductAttrs>;
export const Product = model('Product', productSchema);
