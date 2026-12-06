import { Router } from 'express';
import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { ROLES } from './user.model.js';
import * as adminUsers from './admin-users.service.js';

const UserParams = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id') });
const ListUsersQuery = z.object({
  q: z.string().trim().max(80).optional(),
  role: z.enum(ROLES).optional(),
  blocked: z
    .enum(['true', 'false'])
    .transform(v => v === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});
export const UpdateUserBody = z
  .object({
    role: z.enum(['user', 'seller']).optional(),
    isBlocked: z.boolean().optional(),
  })
  .refine(b => b.role !== undefined || b.isBlocked !== undefined, 'Provide role or isBlocked')
  .openapi('AdminUpdateUserRequest');

export const adminUserRouter = Router();
adminUserRouter.use(requireAuth, requireRole('admin'));

adminUserRouter.get('/', validate({ query: ListUsersQuery }), async (req, res) => {
  const { page, limit, ...filter } = req.validatedQuery as z.infer<typeof ListUsersQuery>;
  const { items, meta } = await adminUsers.listUsers(filter, page, limit);
  sendSuccess(res, items, 200, meta);
});

adminUserRouter.get('/:id', validate({ params: UserParams }), async (req, res) => {
  sendSuccess(res, await adminUsers.getUser(String(req.params.id)));
});

adminUserRouter.patch('/:id', validate({ params: UserParams, body: UpdateUserBody }), async (req, res) => {
  sendSuccess(res, await adminUsers.updateUser(req.auth!, String(req.params.id), req.body));
});

// ---------- OpenAPI ----------
const json = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });
const security = [{ bearerAuth: [] }];
const Stats = z.object({ orders: z.number(), spent: z.number(), products: z.number() });
const AdminUser = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    role: z.enum(ROLES),
    isBlocked: z.boolean(),
    blockedAt: z.string().optional(),
    lastLoginAt: z.string().optional(),
    createdAt: z.string(),
    stats: Stats,
  })
  .openapi('AdminUser');

registry.registerPath({
  method: 'get',
  path: '/admin/users',
  tags: ['Admin'],
  summary: 'Search accounts, with order count, spend and live products per user',
  security,
  request: { query: ListUsersQuery },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(z.array(AdminUser))) },
    403: errorResponse('Admins only'),
  },
});
registry.registerPath({
  method: 'get',
  path: '/admin/users/{id}',
  tags: ['Admin'],
  summary: 'One account with stats and the 5 latest orders',
  security,
  request: { params: UserParams },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(AdminUser)) },
    404: errorResponse('Not found'),
  },
});
registry.registerPath({
  method: 'patch',
  path: '/admin/users/{id}',
  tags: ['Admin'],
  summary: 'Shopper ⇄ seller, block / unblock (blocking ends every session)',
  security,
  request: { params: UserParams, body: json(UpdateUserBody) },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(AdminUser)) },
    403: errorResponse('Own account or another admin'),
    409: errorResponse('Seller still has live products'),
  },
});
