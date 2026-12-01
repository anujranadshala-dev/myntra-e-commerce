import { Schema, model } from 'mongoose';

/**
 * Server-side record of every refresh token, so tokens can be revoked (unlike JWTs).
 *
 * - We store only a SHA-256 hash of the token. A leaked DB dump can't be replayed.
 * - `family` groups every token rotated from one login. If a token that was already used is
 *   presented again, someone has a stolen copy, so the whole family is revoked.
 * - A TTL index makes MongoDB delete expired tokens automatically, with no cron job.
 */
const refreshTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    family: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    replacedByHash: { type: String },
    createdByIp: { type: String },
    userAgent: { type: String, maxlength: 300 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// TTL index: a background task removes documents once `expiresAt` has passed.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = model('RefreshToken', refreshTokenSchema);
