import { Router } from 'express';
import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/response.js';
import { AddressSchema } from '../auth/auth.schema.js';
import { User } from './user.model.js';

const MAX_ADDRESSES = 10;

export const AddressBody = z
  .object({
    name: z.string().trim().min(2).max(80),
    mobile: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
    pincode: z.string().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code'),
    address: z.string().trim().min(5).max(200),
    locality: z.string().trim().max(100).default(''),
    city: z.string().trim().min(2).max(60),
    state: z.string().trim().min(2).max(60),
    type: z.enum(['Home', 'Office', 'Other']).default('Home'),
    isDefault: z.boolean().default(false),
  })
  .openapi('AddressRequest');
const Params = z.object({ addressId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id') });

async function loadUser(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.unauthorized('Account no longer exists');
  return user;
}

const serialize = (user: Awaited<ReturnType<typeof loadUser>>) =>
  (user.toJSON() as { addresses: unknown[] }).addresses;

/** Invariant: if any addresses exist, exactly one of them is the default. */
function normalizeDefault(user: Awaited<ReturnType<typeof loadUser>>, preferredId?: string) {
  if (user.addresses.length === 0) return;
  const preferred =
    preferredId ?? user.addresses.find(a => a.isDefault)?._id.toString() ?? user.addresses[0]._id.toString();
  for (const a of user.addresses) a.isDefault = a._id.toString() === preferred;
}

export const addressRouter = Router();
addressRouter.use(requireAuth);

addressRouter.get('/', async (req, res) => {
  sendSuccess(res, serialize(await loadUser(req.auth!.userId)));
});

addressRouter.post('/', validate({ body: AddressBody }), async (req, res) => {
  const user = await loadUser(req.auth!.userId);
  if (user.addresses.length >= MAX_ADDRESSES)
    throw ApiError.conflict(`You can save up to ${MAX_ADDRESSES} addresses`);
  user.addresses.push(req.body);
  const added = user.addresses[user.addresses.length - 1];
  normalizeDefault(
    user,
    req.body.isDefault || user.addresses.length === 1 ? added._id.toString() : undefined,
  );
  await user.save();
  sendSuccess(res, serialize(user), 201);
});

addressRouter.put('/:addressId', validate({ params: Params, body: AddressBody }), async (req, res) => {
  const user = await loadUser(req.auth!.userId);
  const address = user.addresses.id(String(req.params.addressId));
  if (!address) throw ApiError.notFound('Address not found');
  address.set(req.body);
  normalizeDefault(user, req.body.isDefault ? address._id.toString() : undefined);
  await user.save();
  sendSuccess(res, serialize(user));
});

addressRouter.delete('/:addressId', validate({ params: Params }), async (req, res) => {
  const user = await loadUser(req.auth!.userId);
  const address = user.addresses.id(String(req.params.addressId));
  if (!address) throw ApiError.notFound('Address not found');
  address.deleteOne();
  normalizeDefault(user); // if the default was deleted, promote the first remaining address
  await user.save();
  sendSuccess(res, serialize(user));
});

// ---------- OpenAPI ----------
const security = [{ bearerAuth: [] }];
const list = (description: string) => ({
  description,
  content: { 'application/json': { schema: successEnvelope(z.array(AddressSchema)) } },
});
const json = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });
registry.registerPath({
  method: 'get',
  path: '/users/me/addresses',
  tags: ['Addresses'],
  summary: 'My saved addresses',
  security,
  responses: { 200: list('OK') },
});
registry.registerPath({
  method: 'post',
  path: '/users/me/addresses',
  tags: ['Addresses'],
  summary: 'Add an address (the first one becomes the default)',
  security,
  request: { body: json(AddressBody) },
  responses: { 201: list('All addresses'), 422: errorResponse('Validation failed') },
});
registry.registerPath({
  method: 'put',
  path: '/users/me/addresses/{addressId}',
  tags: ['Addresses'],
  summary: 'Replace an address',
  security,
  request: { params: Params, body: json(AddressBody) },
  responses: { 200: list('All addresses'), 404: errorResponse('Not found') },
});
registry.registerPath({
  method: 'delete',
  path: '/users/me/addresses/{addressId}',
  tags: ['Addresses'],
  summary: 'Delete an address',
  security,
  request: { params: Params },
  responses: { 200: list('All addresses'), 404: errorResponse('Not found') },
});
