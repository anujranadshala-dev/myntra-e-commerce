import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { User, type UserDocument } from '../users/user.model.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';
import { issueRefreshToken, rotateRefreshToken, signAccessToken } from './token.service.js';

interface ClientInfo {
  ip?: string;
  userAgent?: string;
}

/**
 * Compared against when the email doesn't exist, so "unknown email" and "wrong password"
 * take the same time. Otherwise response timing would reveal which emails are registered.
 */
const DUMMY_HASH = bcrypt.hashSync('timing-attack-mitigation', env.BCRYPT_ROUNDS);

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

  user.lastLoginAt = new Date();
  await user.save();
  return buildSession(user, client);
}

export async function refresh(presentedToken: string, client: ClientInfo) {
  const rotated = await rotateRefreshToken(presentedToken, client);
  const user = await User.findById(rotated.userId);
  if (!user) throw ApiError.unauthorized('Account no longer exists');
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
