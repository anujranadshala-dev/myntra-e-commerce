import { Router } from 'express';
import { Schema, model, isValidObjectId } from 'mongoose';
import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { serializeDoc } from '../../lib/serialize.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/response.js';
import { Product } from '../products/product.model.js';
import { ProductSchema } from '../products/product.schema.js';

const MAX_WISHLIST = 200;

// ---------- model ----------
const wishlistSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    productIds: { type: [Schema.Types.ObjectId], ref: 'Product', default: [] },
  },
  { timestamps: true },
);
export const Wishlist = model('Wishlist', wishlistSchema);

// ---------- service ----------
async function view(userId: string) {
  const doc = await Wishlist.findOne({ userId }).lean();
  const ids = doc?.productIds ?? [];
  const products = await Product.find({ _id: { $in: ids }, isActive: true }).lean();
  // Preserve "most recently added first".
  const order = new Map(ids.map((id, i) => [id.toString(), i]));
  products.sort((a, b) => order.get(b._id.toString())! - order.get(a._id.toString())!);
  return { productIds: products.map(p => p._id.toString()), products: products.map(p => serializeDoc(p)) };
}

/** $addToSet / $pull are atomic and idempotent: double-clicks and concurrent tabs can't create duplicates. */
async function add(userId: string, productId: string) {
  if (!isValidObjectId(productId) || !(await Product.exists({ _id: productId, isActive: true }))) {
    throw ApiError.notFound('Product not found');
  }
  const current = await Wishlist.findOne({ userId }).select('productIds').lean();
  if ((current?.productIds.length ?? 0) >= MAX_WISHLIST) {
    throw ApiError.conflict(`Your wishlist can hold up to ${MAX_WISHLIST} items`);
  }
  await Wishlist.updateOne({ userId }, { $addToSet: { productIds: productId } }, { upsert: true });
  return view(userId);
}

async function remove(userId: string, productId: string) {
  if (isValidObjectId(productId)) await Wishlist.updateOne({ userId }, { $pull: { productIds: productId } });
  return view(userId);
}

// ---------- routes ----------
const Params = z.object({ productId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id') });

export const wishlistRouter = Router();
wishlistRouter.use(requireAuth);
wishlistRouter.get('/', async (req, res) => sendSuccess(res, await view(req.auth!.userId)));
wishlistRouter.put('/:productId', validate({ params: Params }), async (req, res) => {
  sendSuccess(res, await add(req.auth!.userId, String(req.params.productId)));
});
wishlistRouter.delete('/:productId', validate({ params: Params }), async (req, res) => {
  sendSuccess(res, await remove(req.auth!.userId, String(req.params.productId)));
});

// ---------- OpenAPI ----------
const WishlistSchema = z
  .object({ productIds: z.array(z.string()), products: z.array(ProductSchema) })
  .openapi('Wishlist');
const ok = {
  200: { description: 'OK', content: { 'application/json': { schema: successEnvelope(WishlistSchema) } } },
};
const security = [{ bearerAuth: [] }];
registry.registerPath({
  method: 'get',
  path: '/wishlist',
  tags: ['Wishlist'],
  summary: 'My wishlist',
  security,
  responses: ok,
});
registry.registerPath({
  method: 'put',
  path: '/wishlist/{productId}',
  tags: ['Wishlist'],
  summary: 'Add a product (idempotent)',
  security,
  request: { params: Params },
  responses: { ...ok, 404: errorResponse('Product not found') },
});
registry.registerPath({
  method: 'delete',
  path: '/wishlist/{productId}',
  tags: ['Wishlist'],
  summary: 'Remove a product (idempotent)',
  security,
  request: { params: Params },
  responses: ok,
});
