import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { serializeDoc } from '../../lib/serialize.js';

export const ROLES = ['user', 'seller', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const INDIAN_MOBILE = /^[6-9]\d{9}$/;

const addressSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    mobile: { type: String, required: true, match: INDIAN_MOBILE },
    pincode: { type: String, required: true, match: /^[1-9]\d{5}$/ },
    address: { type: String, required: true, trim: true, maxlength: 200 },
    locality: { type: String, trim: true, maxlength: 100, default: '' },
    city: { type: String, required: true, trim: true, maxlength: 60 },
    state: { type: String, required: true, trim: true, maxlength: 60 },
    type: { type: String, enum: ['Home', 'Office', 'Other'], default: 'Home' },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    // `unique` creates a unique index. That index (not an app-level "find first") is what makes
    // duplicate sign-ups impossible, even when two requests race.
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    // select:false means the hash is never loaded unless a query asks for it explicitly with .select('+passwordHash').
    // Absent for accounts created with Google that never set a password.
    passwordHash: { type: String, select: false },
    /** False for Google-only accounts. Kept separately because passwordHash is never loaded with the user. */
    hasPassword: { type: Boolean, default: true },
    /** Google's stable account ID (`sub`). Sparse: most accounts don't have one. */
    googleId: { type: String, unique: true, sparse: true },
    role: { type: String, enum: ROLES, default: 'user' },
    mobile: { type: String, match: INDIAN_MOBILE },
    addresses: { type: [addressSchema], default: [] },
    lastLoginAt: { type: Date },
    /** Set by an admin. A blocked account can't log in or refresh its session (see auth.service.ts). */
    isBlocked: { type: Boolean, default: false },
    blockedAt: { type: Date },
    // Profile photo stored as bytes (small, ≤ 64 kB after client-side resize). select:false keeps it out of
    // every user query. It's served by GET /users/:id/avatar with long-lived caching.
    avatar: { type: Buffer, select: false },
    avatarContentType: { type: String, select: false },
    /** Also the cache-busting version in avatarUrl. */
    avatarUpdatedAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: false,
      transform: (_doc: unknown, ret: Record<string, unknown>) => {
        const { avatar: _a, avatarContentType: _c, avatarUpdatedAt, googleId, ...rest } = ret;
        const out = serializeDoc<Record<string, unknown>>(rest);
        out.googleLinked = typeof googleId === 'string';
        if (avatarUpdatedAt instanceof Date) {
          out.avatarUrl = `/api/v1/users/${out.id}/avatar?v=${avatarUpdatedAt.getTime()}`;
        }
        return out;
      },
    },
  },
);

export type UserAttrs = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<UserAttrs>;
export const User = model('User', userSchema);
