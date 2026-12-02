import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { MAX_QTY_PER_ITEM } from '../pricing/pricing.js';

const cartItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    size: { type: String, required: true, maxlength: 10 },
    quantity: { type: Number, required: true, min: 1, max: MAX_QTY_PER_ITEM },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

/**
 * One cart per user. It stores only references (productId, size, qty), never prices:
 * prices are read live from the products collection, so a price change shows up in the cart immediately.
 */
const cartSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    items: {
      type: [cartItemSchema],
      default: [],
      validate: [(v: unknown[]) => v.length <= 50, 'A cart can hold at most 50 lines'],
    },
    couponCode: { type: String, default: null },
  },
  {
    timestamps: true,
    // Two concurrent saves of the same cart: the second gets a VersionError (→ 409) instead of silently
    // overwriting the first (a "lost update").
    optimisticConcurrency: true,
  },
);

export type CartAttrs = InferSchemaType<typeof cartSchema>;
export type CartDocument = HydratedDocument<CartAttrs>;
export const Cart = model('Cart', cartSchema);
