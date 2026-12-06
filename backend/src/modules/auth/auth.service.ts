import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { User, type UserDocument } from '../users/user.model.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';
import { issueRefreshToken, revokeAllForUser, rotateRefreshToken, signAccessToken } from './token.service.js';
import { RefreshToken } from './refreshToken.model.js';
import { verifyGoogleIdToken } from './google.js';
import { withTransaction } from '../../lib/transaction.js';
import { Cart } from '../cart/cart.model.js';
import { Wishlist } from '../wishlist/wishlist.js';
import { ChatSession } from '../assistant/session.model.js';
import { CANCELLABLE, Order } from '../orders/order.model.js';
import { cancelOrder } from '../orders/order.service.js';
import { Product } from '../products/product.model.js';

interface ClientInfo {
  ip?: string;
  userAgent?: string;
}

/**
 * Compared against when the email doesn't exist, so "unknown email" and "wrong password"
 * take the same time. Otherwise response timing would reveal which emails are registered.
 */
const DUMMY_HASH = bcrypt.hashSync('timing-attack-mitigation', env.BCRYPT_ROUNDS);

export const BLOCKED_MESSAGE = 'This account has been blocked. Please contact support.';

/** Blocked accounts get no new sessions. Existing ones were revoked when the admin blocked the account. */
function assertNotBlocked(user: UserDocument) {
  if (user.isBlocked) throw ApiError.forbidden(BLOCKED_MESSAGE);
}

async function buildSession(user: UserDocument, client: ClientInfo) {
  const refresh = await issueRefreshToken(user._id, client);
  return {
    user: user.toJSON(),
    accessToken: signAccessToken(user.id, user.role),
    accessTokenExpiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    refresh,
  };
}

export async function register(input: RegisterInput, client: ClientInfo) {
  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
  // A duplicate email hits the unique index → E11000 → errorHandler maps it to 409 Conflict.
  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash,
    role: input.role,
    lastLoginAt: new Date(),
  });
  return buildSession(user, client);
}

export async function login(input: LoginInput, client: ClientInfo) {
  const user = await User.findOne({ email: input.email }).select('+passwordHash');
  const valid = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) throw ApiError.unauthorized('Invalid email or password');
  // Checked only after the password, so the response never tells a stranger that an account is blocked.
  assertNotBlocked(user);

  user.lastLoginAt = new Date();
  await user.save();
  return buildSession(user, client);
}

/**
 * "Continue with Google": one endpoint for both sign-up and login.
 *  1. Known Google account → log in.
 *  2. Email already registered with a password → link Google to that account. Google has just proved
 *     this person owns the email, but nobody ever proved that for the password (we don't verify emails
 *     at sign-up). Someone could have registered the victim's address first and waited ("pre-account
 *     hijacking"). So on linking, that password is removed and every existing session is ended. The
 *     owner can set a new password from their profile.
 *  3. New email → create a shopper account without a password.
 */
export async function loginWithGoogle(idToken: string, client: ClientInfo) {
  const google = await verifyGoogleIdToken(idToken);

  const known = await User.findOne({ googleId: google.sub });
  if (known) {
    assertNotBlocked(known);
    known.lastLoginAt = new Date();
    await known.save();
    return buildSession(known, client);
  }

  const existing = await User.findOne({ email: google.email });
  if (existing) {
    assertNotBlocked(existing);
    // Already linked to another Google account (e.g. a work address that was reassigned): never take it over.
    if (existing.googleId) {
      throw ApiError.conflict('This email is linked to a different Google account');
    }
    existing.googleId = google.sub;
    existing.passwordHash = undefined;
    existing.hasPassword = false;
    existing.lastLoginAt = new Date();
    await existing.save();
    await revokeAllForUser(existing.id);
    return { ...(await buildSession(existing, client)), linked: true as const };
  }

  // A race between two first sign-ins hits the unique indexes (email, googleId) → 409, not a duplicate.
  const user = await User.create({
    name: google.name,
    email: google.email,
    googleId: google.sub,
    hasPassword: false,
    role: 'user',
    lastLoginAt: new Date(),
  });
  return { ...(await buildSession(user, client)), created: true as const };
}

export async function refresh(presentedToken: string, client: ClientInfo) {
  const rotated = await rotateRefreshToken(presentedToken, client);
  const user = await User.findById(rotated.userId);
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  if (user.isBlocked) {
    await revokeAllForUser(user.id);
    throw ApiError.forbidden(BLOCKED_MESSAGE);
  }
  return {
    user: user.toJSON(),
    // Role is re-read from the DB here, so a role change takes effect within one access-token lifetime.
    accessToken: signAccessToken(user.id, user.role),
    accessTokenExpiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    refresh: { token: rotated.token, expiresAt: rotated.expiresAt },
  };
}

export async function getUserById(id: string) {
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  return user.toJSON();
}

// ---------------------------------------------------------------------------------------------
// Account security
// ---------------------------------------------------------------------------------------------

/**
 * Re-authentication before a sensitive action. Accounts without a password (Google sign-in) have
 * nothing to re-enter: their access token already proves a recent Google login.
 */
async function verifyPassword(userId: string, password: string | undefined, field = 'body.password') {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  if (!user.passwordHash) return user;
  if (!password) throw ApiError.validation([{ path: field, message: 'Enter your password' }]);
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    throw ApiError.validation([{ path: field, message: 'Password is incorrect' }]);
  }
  return user;
}

/**
 * Changing the password ends every existing session (a stolen refresh token stops working immediately)
 * and starts a fresh one for this device, so the user isn't logged out here.
 * For a Google-only account this SETS a first password (no current one to check).
 */
export async function changePassword(
  userId: string,
  currentPassword: string | undefined,
  newPassword: string,
  client: ClientInfo,
) {
  const user = await verifyPassword(userId, currentPassword, 'body.currentPassword').catch(err => {
    if (err instanceof ApiError && err.code === 'VALIDATION_ERROR' && currentPassword) {
      throw ApiError.validation([{ path: 'body.currentPassword', message: 'Current password is incorrect' }]);
    }
    throw err;
  });
  user.passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
  user.hasPassword = true;
  await user.save();
  await revokeAllForUser(user.id);
  return buildSession(user, client);
}

/**
 * Account deletion (the "right to erasure"):
 *  - blocked while an order is on its way (it can't be cancelled any more)
 *  - unshipped orders are cancelled first, which releases their reserved stock
 *  - past orders are KEPT for accounting/tax but scrubbed of personal data (name, phone, street address)
 *  - a seller's products are deactivated
 *  - cart, wishlist, chat history, sessions and the user document are deleted in one transaction
 * Admin accounts can't delete themselves here (avoids locking the store out of administration).
 */
export async function deleteAccount(userId: string, password: string | undefined) {
  const user = await verifyPassword(userId, password);
  if (user.role === 'admin')
    throw ApiError.forbidden('Admin accounts cannot be deleted from the profile page');

  const inTransit = await Order.exists({ userId, status: { $in: ['SHIPPED', 'OUT_FOR_DELIVERY'] } });
  if (inTransit) {
    throw ApiError.conflict(
      'You have an order on its way. You can delete your account after it has been delivered.',
    );
  }

  const open = await Order.find({ userId, status: { $in: CANCELLABLE } }).select('_id');
  for (const o of open) await cancelOrder({ userId, role: 'user' }, o._id.toString(), 'Account deleted');

  await withTransaction(async session => {
    await Order.updateMany(
      { userId },
      {
        $set: {
          'shippingAddress.name': 'Deleted user',
          'shippingAddress.mobile': '',
          'shippingAddress.address': '',
          'shippingAddress.locality': '',
        },
      },
      { session },
    );
    if (user.role === 'seller')
      await Product.updateMany({ sellerId: userId }, { $set: { isActive: false } }, { session });
    // Sequential on purpose: a transaction's session must not run operations in parallel.
    await Cart.deleteOne({ userId }, { session });
    await Wishlist.deleteOne({ userId }, { session });
    await ChatSession.deleteMany({ userId }, { session });
    await RefreshToken.deleteMany({ userId }, { session });
    await User.deleteOne({ _id: userId }, { session });
  });
}
