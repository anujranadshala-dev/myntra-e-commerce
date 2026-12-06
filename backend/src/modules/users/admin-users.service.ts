import { Types, isValidObjectId } from 'mongoose';
import { escapeRegex } from '../../lib/regex.js';
import { ApiError } from '../../utils/ApiError.js';
import { revokeAllForUser } from '../auth/token.service.js';
import { Order } from '../orders/order.model.js';
import { Product } from '../products/product.model.js';
import { User, type Role } from './user.model.js';

/** Orders that never turned into a sale don't count towards a customer's spend. */
const NOT_A_SALE = ['PENDING_PAYMENT', 'CANCELLED'];

interface Actor {
  userId: string;
  role: Role;
}

/** Order count and spend per buyer, and active product count per seller, for a set of users (one query each). */
async function statsFor(ids: Types.ObjectId[]) {
  const [orders, products] = await Promise.all([
    Order.aggregate<{ _id: Types.ObjectId; orders: number; spent: number }>([
      { $match: { userId: { $in: ids } } },
      {
        $group: {
          _id: '$userId',
          orders: { $sum: 1 },
          spent: { $sum: { $cond: [{ $in: ['$status', NOT_A_SALE] }, 0, '$pricing.totalAmount'] } },
        },
      },
    ]),
    Product.aggregate<{ _id: Types.ObjectId; products: number }>([
      { $match: { sellerId: { $in: ids }, isActive: true } },
      { $group: { _id: '$sellerId', products: { $sum: 1 } } },
    ]),
  ]);
  const byId = new Map<string, { orders: number; spent: number; products: number }>();
  for (const id of ids) byId.set(String(id), { orders: 0, spent: 0, products: 0 });
  for (const o of orders) Object.assign(byId.get(String(o._id))!, { orders: o.orders, spent: o.spent });
  for (const p of products) byId.get(String(p._id))!.products = p.products;
  return byId;
}

export async function listUsers(
  filter: { q?: string; role?: Role; blocked?: boolean },
  page: number,
  limit: number,
) {
  const search = filter.q ? new RegExp(escapeRegex(filter.q), 'i') : null;
  const query = {
    ...(filter.role ? { role: filter.role } : {}),
    ...(filter.blocked !== undefined ? { isBlocked: filter.blocked ? true : { $ne: true } } : {}),
    ...(search ? { $or: [{ name: search }, { email: search }] } : {}),
  };
  const [docs, total] = await Promise.all([
    User.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(query),
  ]);
  const stats = await statsFor(docs.map(d => d._id));
  return {
    items: docs.map(d => ({ ...d.toJSON(), stats: stats.get(d.id)! })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function getUser(id: string) {
  if (!isValidObjectId(id)) throw ApiError.notFound('User not found');
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  const [stats, recentOrders] = await Promise.all([
    statsFor([user._id]),
    Order.find({ userId: user._id })
      .sort({ createdAt: -1, _id: -1 })
      .limit(5)
      .select('orderNumber status payment.status pricing.totalAmount items.quantity createdAt')
      .lean(),
  ]);
  return {
    ...user.toJSON(),
    stats: stats.get(user.id)!,
    recentOrders: recentOrders.map(o => ({
      id: String(o._id),
      orderNumber: o.orderNumber,
      status: o.status,
      paymentStatus: o.payment?.status,
      totalAmount: o.pricing?.totalAmount ?? 0,
      units: o.items.reduce((n, i) => n + i.quantity, 0),
      createdAt: o.createdAt,
    })),
  };
}

/**
 * Admin changes to an account: shopper ⇄ seller, and block / unblock.
 *  - Admins can't change their own account here (no locking yourself out) or other admins.
 *  - Promoting to admin isn't offered: that stays a deliberate database operation.
 *  - A seller with live products can't be turned back into a shopper: their listings would be orphaned.
 *  - Blocking ends every session at once (refresh tokens revoked). The short-lived access token still in
 *    the browser stops working within its lifetime (15 minutes by default).
 */
export async function updateUser(
  actor: Actor,
  id: string,
  change: { role?: 'user' | 'seller'; isBlocked?: boolean },
) {
  if (!isValidObjectId(id)) throw ApiError.notFound('User not found');
  if (id === actor.userId) throw ApiError.forbidden("You can't change your own account here");
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === 'admin') throw ApiError.forbidden("Admin accounts can't be changed here");

  if (change.role && change.role !== user.role) {
    if (change.role === 'user') {
      const live = await Product.countDocuments({ sellerId: user._id, isActive: true });
      if (live > 0) {
        throw ApiError.conflict(
          `This seller still has ${live} live ${live === 1 ? 'product' : 'products'}. Remove them first.`,
        );
      }
    }
    user.role = change.role;
  }

  if (change.isBlocked !== undefined && change.isBlocked !== user.isBlocked) {
    user.isBlocked = change.isBlocked;
    user.blockedAt = change.isBlocked ? new Date() : undefined;
  }

  await user.save();
  if (change.isBlocked) await revokeAllForUser(user.id);
  return getUser(user.id);
}
