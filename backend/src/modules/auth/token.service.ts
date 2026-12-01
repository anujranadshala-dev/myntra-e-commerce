import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import type { Role } from '../users/user.model.js';
import { RefreshToken } from './refreshToken.model.js';

const ISSUER = 'myntra-api';
const AUDIENCE = 'myntra-web';
/** A token reused within this window is treated as a benign race (two tabs refreshing), not theft. */
const REUSE_GRACE_MS = 10_000;

export interface AccessTokenPayload {
  sub: string;
  role: Role;
}

// ---------- Access tokens (stateless JWT, short-lived) ----------

export function signAccessToken(userId: string, role: Role): string {
  return jwt.sign({ role }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithm: 'HS256',
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    // Pinning `algorithms` prevents algorithm-confusion attacks (e.g. "alg": "none").
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: AUDIENCE,
    }) as jwt.JwtPayload;
    if (typeof decoded.sub !== 'string') throw new Error('missing sub');
    return { sub: decoded.sub, role: decoded.role as Role };
  } catch (err) {
    const expired = err instanceof jwt.TokenExpiredError;
    throw ApiError.unauthorized(expired ? 'Access token expired' : 'Invalid access token');
  }
}

// ---------- Refresh tokens (opaque, stored hashed, rotated on every use) ----------

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

interface ClientInfo {
  ip?: string;
  userAgent?: string;
}

export interface IssuedRefreshToken {
  token: string;
  expiresAt: Date;
}

async function persistRefreshToken(
  userId: Types.ObjectId | string,
  family: string,
  client: ClientInfo,
): Promise<IssuedRefreshToken & { tokenHash: string }> {
  const token = randomBytes(48).toString('base64url');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  await RefreshToken.create({
    tokenHash,
    userId,
    family,
    expiresAt,
    createdByIp: client.ip,
    userAgent: client.userAgent?.slice(0, 300),
  });
  return { token, tokenHash, expiresAt };
}

/** Starts a new token family (on login or register). */
export async function issueRefreshToken(userId: Types.ObjectId | string, client: ClientInfo) {
  const { token, expiresAt } = await persistRefreshToken(userId, randomUUID(), client);
  return { token, expiresAt };
}

/**
 * Rotation: the presented token is atomically marked as used and a new one is issued in the same family.
 * If an already-used token shows up again outside the grace window, we assume it was stolen and
 * revoke every token in the family, which logs out both the attacker and the victim.
 */
export async function rotateRefreshToken(presented: string, client: ClientInfo) {
  const tokenHash = hashToken(presented);
  const now = new Date();

  // Atomic "claim": only one concurrent request can flip revokedAt from null.
  const claimed = await RefreshToken.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: now } },
    { $set: { revokedAt: now } },
    { returnDocument: 'after' },
  );

  if (!claimed) {
    const existing = await RefreshToken.findOne({ tokenHash });
    if (existing?.revokedAt && now.getTime() - existing.revokedAt.getTime() > REUSE_GRACE_MS) {
      await RefreshToken.updateMany(
        { family: existing.family, revokedAt: null },
        { $set: { revokedAt: now } },
      );
    }
    throw ApiError.unauthorized('Session expired. Please log in again.');
  }

  const next = await persistRefreshToken(claimed.userId, claimed.family, client);
  claimed.replacedByHash = next.tokenHash;
  await claimed.save();

  return { userId: claimed.userId.toString(), token: next.token, expiresAt: next.expiresAt };
}

export async function revokeRefreshToken(presented: string) {
  await RefreshToken.updateOne(
    { tokenHash: hashToken(presented), revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

/** "Log out everywhere". Also used after a password change. */
export async function revokeAllForUser(userId: string) {
  await RefreshToken.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}
