import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';
import { ROLES } from '../users/user.model.js';

const email = z
  .email('Invalid email address')
  .max(254)
  .transform(v => v.toLowerCase().trim())
  .openapi({ example: 'john@example.com' });

// bcrypt only uses the first 72 bytes of a password, so longer ones are rejected rather than silently truncated.
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine(v => Buffer.byteLength(v, 'utf8') <= 72, 'Password must be at most 72 bytes')
  .openapi({ example: 'password123' });

export const RegisterBody = z
  .object({
    name: z.string().trim().min(2).max(80).openapi({ example: 'John Doe' }),
    email,
    password,
    // Self-service sign-up can only create shoppers or sellers. Admins are never self-assigned.
    role: z.enum(['user', 'seller']).default('user'),
  })
  .openapi('RegisterRequest');

export const LoginBody = z
  .object({ email, password: z.string().min(1, 'Password is required') })
  .openapi('LoginRequest');

export const AddressSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    mobile: z.string(),
    pincode: z.string(),
    address: z.string(),
    locality: z.string(),
    city: z.string(),
    state: z.string(),
    type: z.enum(['Home', 'Office', 'Other']),
    isDefault: z.boolean(),
  })
  .openapi('Address');

export const UserSchema = z
  .object({
    id: z.string().openapi({ example: '665f1c2b1e3a4d4f6b9a512b' }),
    name: z.string(),
    email: z.string(),
    role: z.enum(ROLES),
    addresses: z.array(AddressSchema),
    hasPassword: z
      .boolean()
      .openapi({ description: 'False for accounts created with Google that never set a password' }),
    googleLinked: z
      .boolean()
      .openapi({ description: 'True when "Continue with Google" is linked to this account' }),
    createdAt: z.string(),
  })
  .openapi('User');

export const AuthResponse = z
  .object({ user: UserSchema, accessToken: z.string(), accessTokenExpiresIn: z.number() })
  .openapi('AuthResponse');

export const GoogleLoginBody = z
  .object({
    credential: z
      .string()
      .min(20)
      .max(4096)
      .openapi({ description: 'ID token from Google Identity Services' }),
  })
  .openapi('GoogleLoginRequest');
export type GoogleLoginInput = z.infer<typeof GoogleLoginBody>;

export const AuthConfigResponse = z
  .object({
    googleClientId: z
      .string()
      .nullable()
      .openapi({ description: 'OAuth client ID for the Google button. null = Google sign-in disabled' }),
  })
  .openapi('AuthConfig');

export type RegisterInput = z.infer<typeof RegisterBody>;
export type LoginInput = z.infer<typeof LoginBody>;

export const ChangePasswordBody = z
  .object({
    // Optional only for Google accounts without a password yet (setting a first password).
    // The service still requires it whenever the account has one.
    currentPassword: z.string().min(1, 'Enter your current password').optional(),
    newPassword: password,
  })
  .refine(v => v.currentPassword !== v.newPassword, {
    path: ['newPassword'],
    message: 'New password must be different from the current one',
  })
  .openapi('ChangePasswordRequest');
export type ChangePasswordInput = z.infer<typeof ChangePasswordBody>;

export const DeleteAccountBody = z
  .object({
    // Required when the account has a password (the service checks); Google-only accounts have none.
    password: z.string().min(1, 'Enter your password').optional(),
    // Typed confirmation: a deliberate step, so an account is never deleted by an accidental click.
    confirm: z.literal('DELETE', { message: 'Type DELETE to confirm' }),
  })
  .openapi('DeleteAccountRequest');
export type DeleteAccountInput = z.infer<typeof DeleteAccountBody>;

// ---------- OpenAPI ----------

registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
});

const json = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });
const cookieNote = 'Sets an httpOnly `refresh_token` cookie (path /api/v1/auth).';

registry.registerPath({
  method: 'post',
  path: '/auth/register',
  tags: ['Auth'],
  summary: 'Create an account',
  description: cookieNote,
  request: { body: json(RegisterBody) },
  responses: {
    201: { description: 'Created', ...json(successEnvelope(AuthResponse)) },
    409: errorResponse('Email already registered'),
    422: errorResponse('Validation failed'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/login',
  tags: ['Auth'],
  summary: 'Log in with email and password',
  description: cookieNote,
  request: { body: json(LoginBody) },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(AuthResponse)) },
    401: errorResponse('Invalid credentials'),
    429: errorResponse('Too many attempts'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/google',
  tags: ['Auth'],
  summary: 'Continue with Google (sign up or log in)',
  description: `Send the ID token from Google's button. The server verifies it with Google. A new email creates an account; an existing one is linked (its password is removed and other sessions end, to stop pre-account hijacking). ${cookieNote}`,
  request: { body: json(GoogleLoginBody) },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(AuthResponse)) },
    401: errorResponse('Invalid or unverified Google token'),
    409: errorResponse('Email linked to a different Google account'),
    503: errorResponse('Google sign-in not configured'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/auth/config',
  tags: ['Auth'],
  summary: 'Public sign-in options for the web app',
  responses: { 200: { description: 'OK', ...json(successEnvelope(AuthConfigResponse)) } },
});

registry.registerPath({
  method: 'post',
  path: '/auth/refresh',
  tags: ['Auth'],
  summary: 'Rotate the refresh cookie and get a new access token',
  description:
    'Reads the `refresh_token` cookie. Every call invalidates the old token. Reusing an old token revokes the whole session family.',
  responses: {
    200: { description: 'OK', ...json(successEnvelope(AuthResponse)) },
    401: errorResponse('Missing, expired or revoked refresh token'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/auth/logout',
  tags: ['Auth'],
  summary: 'Revoke the current session and clear the cookie',
  responses: { 204: { description: 'Logged out' } },
});

registry.registerPath({
  method: 'get',
  path: '/auth/me',
  tags: ['Auth'],
  summary: 'Current user',
  security: [{ bearerAuth: [] }],
  responses: {
    200: { description: 'OK', ...json(successEnvelope(UserSchema)) },
    401: errorResponse('Not authenticated'),
  },
});
