import { Types, isValidObjectId } from 'mongoose';
import { ApiError } from '../../utils/ApiError.js';
import { Product } from '../products/product.model.js';
import { MAX_QTY_PER_ITEM, computePriceSummary, findCoupon, type PriceSummary } from '../pricing/pricing.js';
import { Cart, type CartDocument } from './cart.model.js';

export type LineIssue = 'UNAVAILABLE' | 'OUT_OF_STOCK' | 'INSUFFICIENT_STOCK' | 'SIZE_UNAVAILABLE';

export interface CartProductSnapshot {
  id: string;
  slug: string;
  title: string;
  brand: string;
  image: string;
  price: number;
  originalPrice: number;
  discountPercentage: number;
  sizes: string[];
  stock: number;
}

export interface CartLineView {
  id: string;
  productId: string;
  size: string;
  quantity: number;
  product: CartProductSnapshot | null;
  issue: LineIssue | null;
}

export interface CartView {
  items: CartLineView[];
  summary: PriceSummary;
  /** False if any line has an issue. Checkout is blocked until the user fixes the cart. */
  checkoutReady: boolean;
}

/** Atomic upsert: concurrent first requests can't create two carts (and the unique index guarantees it). */
export async function getOrCreateCart(userId: string): Promise<CartDocument> {
  return Cart.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId, items: [], couponCode: null } },
    { upsert: true, returnDocument: 'after' },
  ).orFail();
}

export async function buildCartView(cart: CartDocument): Promise<CartView> {
  const ids = [...new Set(cart.items.map(i => i.productId.toString()))];
  const products = await Product.find({ _id: { $in: ids } })
    .select('slug title brand images price originalPrice discountPercentage sizes stock isActive')
    .lean();
  const byId = new Map(products.map(p => [p._id.toString(), p]));

  const items: CartLineView[] = cart.items.map(item => {
    const p = byId.get(item.productId.toString());
    let issue: LineIssue | null = null;
    if (!p || !p.isActive) issue = 'UNAVAILABLE';
    else if (!p.sizes.includes(item.size)) issue = 'SIZE_UNAVAILABLE';
    else if (p.stock === 0) issue = 'OUT_OF_STOCK';
    else if (p.stock < item.quantity) issue = 'INSUFFICIENT_STOCK';

    return {
      id: item._id.toString(),
      productId: item.productId.toString(),
      size: item.size,
      quantity: item.quantity,
      issue,
      product: p
        ? {
            id: p._id.toString(),
            slug: p.slug,
            title: p.title,
            brand: p.brand,
            image: p.images[0],
            price: p.price,
            originalPrice: p.originalPrice,
            discountPercentage: p.discountPercentage,
            sizes: p.sizes,
            stock: p.stock,
          }
        : null,
    };
  });

  // Only purchasable lines count towards the total.
  const priced = items.filter(i => !i.issue && i.product);
  const summary = computePriceSummary(
    priced.map(i => ({
      price: i.product!.price,
      originalPrice: i.product!.originalPrice,
      quantity: i.quantity,
    })),
    cart.couponCode ?? null,
  );
  return { items, summary, checkoutReady: items.length > 0 && items.every(i => !i.issue) };
}

export async function getCart(userId: string) {
  return buildCartView(await getOrCreateCart(userId));
}

async function loadPurchasableProduct(productId: string, size: string) {
  if (!isValidObjectId(productId)) throw ApiError.notFound('Product not found');
  const product = await Product.findOne({ _id: productId, isActive: true }).select('sizes stock').lean();
  if (!product) throw ApiError.notFound('Product not found');
  if (!product.sizes.includes(size)) {
    throw ApiError.validation([
      { path: 'body.size', message: `Size ${size} is not available for this product` },
    ]);
  }
  return product;
}

function assertStock(stock: number, quantity: number) {
  if (stock === 0) throw new ApiError(409, 'OUT_OF_STOCK', 'This item is out of stock');
  if (quantity > stock) throw new ApiError(409, 'OUT_OF_STOCK', `Only ${stock} left in stock`);
}

export async function addItem(userId: string, input: { productId: string; size: string; quantity: number }) {
  const product = await loadPurchasableProduct(input.productId, input.size);
  const cart = await getOrCreateCart(userId);

  const existing = cart.items.find(i => i.productId.toString() === input.productId && i.size === input.size);
  const quantity = Math.min((existing?.quantity ?? 0) + input.quantity, MAX_QTY_PER_ITEM);
  assertStock(product.stock, quantity);

  if (existing) existing.quantity = quantity;
  else cart.items.push({ productId: new Types.ObjectId(input.productId), size: input.size, quantity });
  await cart.save();
  return buildCartView(cart);
}

function findLine(cart: CartDocument, itemId: string) {
  const line = cart.items.id(itemId);
  if (!line) throw ApiError.notFound('Cart item not found');
  return line;
}

export async function updateItem(userId: string, itemId: string, quantity: number) {
  const cart = await getOrCreateCart(userId);
  const line = findLine(cart, itemId);
  const product = await loadPurchasableProduct(line.productId.toString(), line.size);
  assertStock(product.stock, quantity);
  line.quantity = quantity;
  await cart.save();
  return buildCartView(cart);
}

export async function removeItem(userId: string, itemId: string) {
  const cart = await getOrCreateCart(userId);
  findLine(cart, itemId).deleteOne();
  await cart.save();
  return buildCartView(cart);
}

export async function clearCart(userId: string) {
  const cart = await getOrCreateCart(userId);
  cart.items.splice(0);
  cart.couponCode = null;
  await cart.save();
  return buildCartView(cart);
}

export async function applyCoupon(userId: string, code: string) {
  const coupon = findCoupon(code);
  if (!coupon) throw ApiError.validation([{ path: 'body.code', message: 'Invalid coupon code' }]);

  const cart = await getOrCreateCart(userId);
  const view = await buildCartView(cart);
  if (view.summary.subtotal < coupon.minOrderValue) {
    throw ApiError.validation([
      {
        path: 'body.code',
        message: `Add items worth ₹${coupon.minOrderValue - view.summary.subtotal} more to use ${coupon.code}`,
      },
    ]);
  }
  cart.couponCode = coupon.code;
  await cart.save();
  return buildCartView(cart);
}

export async function removeCoupon(userId: string) {
  const cart = await getOrCreateCart(userId);
  cart.couponCode = null;
  await cart.save();
  return buildCartView(cart);
}
