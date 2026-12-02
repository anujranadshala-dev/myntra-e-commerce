import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/response.js';
import { UserSchema } from '../auth/auth.schema.js';
import { INDIAN_MOBILE, User } from './user.model.js';

const MAX_AVATAR_BYTES = 64 * 1024;

export const UpdateProfileBody = z
  .object({
    name: z.string().trim().min(2, 'Name is too short').max(80).optional(),
    // null removes the number
    mobile: z
      .string()
      .regex(INDIAN_MOBILE, 'Enter a valid 10-digit Indian mobile number')
      .nullable()
      .optional(),
  })
  .refine(v => Object.keys(v).length > 0, 'Nothing to update')
  .openapi('UpdateProfileRequest');

export const AvatarBody = z
  .object({ image: z.string().max(100_000).describe('data:image/jpeg|png|webp;base64,…') })
  .openapi('AvatarRequest');

const IdParams = z.object({ id: z.string() });

/**
 * Identify the real file type from its first bytes ("magic numbers"). The declared MIME type is just a
 * claim made by the client, so a script renamed to .png would be rejected here.
 */
function sniffImage(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (
    buf.length > 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

async function me(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  return user;
}

export const profileRouter = Router();

profileRouter.get('/', requireAuth, async (req, res) => {
  sendSuccess(res, (await me(req.auth!.userId)).toJSON());
});

profileRouter.patch('/', requireAuth, validate({ body: UpdateProfileBody }), async (req, res) => {
  const user = await me(req.auth!.userId);
  const { name, mobile } = req.body as z.infer<typeof UpdateProfileBody>;
  if (name !== undefined) user.name = name;
  if (mobile !== undefined) user.mobile = mobile ?? undefined;
  await user.save();
  sendSuccess(res, user.toJSON());
});

profileRouter.put('/avatar', requireAuth, validate({ body: AvatarBody }), async (req, res) => {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
    (req.body as { image: string }).image,
  );
  if (!match)
    throw ApiError.validation([{ path: 'body.image', message: 'Upload a JPEG, PNG or WebP image' }]);
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > MAX_AVATAR_BYTES) {
    throw ApiError.validation([
      { path: 'body.image', message: 'Image is too large (max 64 kB after resizing)' },
    ]);
  }
  const actualType = sniffImage(bytes);
  if (!actualType) throw ApiError.validation([{ path: 'body.image', message: 'File is not a valid image' }]);

  const user = await me(req.auth!.userId);
  user.avatar = bytes;
  user.avatarContentType = actualType; // the sniffed type, not the client's claim
  user.avatarUpdatedAt = new Date();
  await user.save();
  sendSuccess(res, user.toJSON());
});

profileRouter.delete('/avatar', requireAuth, async (req, res) => {
  const user = await me(req.auth!.userId);
  user.set({ avatar: undefined, avatarContentType: undefined, avatarUpdatedAt: undefined });
  await user.save();
  sendSuccess(res, user.toJSON());
});

/** Public image endpoint (used in <img src>). The URL carries ?v=<timestamp>, so it can be cached forever. */
export const avatarImageRouter = Router();
avatarImageRouter.get('/:id/avatar', validate({ params: IdParams }), async (req, res) => {
  const id = String(req.params.id);
  const user = isValidObjectId(id)
    ? await User.findById(id).select('+avatar +avatarContentType').lean()
    : null;
  if (!user?.avatar || !user.avatarContentType) throw ApiError.notFound('No profile photo');
  res.set({
    'Content-Type': user.avatarContentType,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(Buffer.from(user.avatar.buffer ?? user.avatar));
});

// ---------- OpenAPI ----------
const ProfileSchema = UserSchema.extend({
  mobile: z.string().optional(),
  avatarUrl: z.string().optional().openapi({ example: '/api/v1/users/665f…/avatar?v=1733130000000' }),
}).openapi('Profile');
const ok = {
  200: { description: 'OK', content: { 'application/json': { schema: successEnvelope(ProfileSchema) } } },
};
const security = [{ bearerAuth: [] }];
const json = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });

registry.registerPath({
  method: 'get',
  path: '/users/me',
  tags: ['Profile'],
  summary: 'My profile',
  security,
  responses: ok,
});
registry.registerPath({
  method: 'patch',
  path: '/users/me',
  tags: ['Profile'],
  summary: 'Update name and/or mobile (mobile: null removes it). Email is read-only.',
  security,
  request: { body: json(UpdateProfileBody) },
  responses: { ...ok, 422: errorResponse('Validation failed') },
});
registry.registerPath({
  method: 'put',
  path: '/users/me/avatar',
  tags: ['Profile'],
  summary: 'Upload a profile photo (data URL, ≤ 64 kB; type verified from file bytes)',
  security,
  request: { body: json(AvatarBody) },
  responses: { ...ok, 422: errorResponse('Not an image / too large') },
});
registry.registerPath({
  method: 'delete',
  path: '/users/me/avatar',
  tags: ['Profile'],
  summary: 'Remove the profile photo',
  security,
  responses: ok,
});
registry.registerPath({
  method: 'get',
  path: '/users/{id}/avatar',
  tags: ['Profile'],
  summary: 'Profile photo bytes (immutable cache; URL is versioned)',
  request: { params: IdParams },
  responses: {
    200: { description: 'Image', content: { 'image/jpeg': { schema: z.string() } } },
    404: errorResponse('No photo'),
  },
});
