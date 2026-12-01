import bcrypt from 'bcryptjs';
import { User, type Role } from '../modules/users/user.model.js';
import { Product } from '../modules/products/product.model.js';
import { signAccessToken } from '../modules/auth/token.service.js';
import { slugify } from '../modules/products/product.service.js';

let counter = 0;

export async function createUser(role: Role = 'user', password = 'password123') {
  counter += 1;
  const user = await User.create({
    name: `Test ${role} ${counter}`,
    email: `${role}${counter}-${Date.now()}@test.dev`,
    passwordHash: await bcrypt.hash(password, 4),
    role,
  });
  return {
    user,
    password,
    accessToken: signAccessToken(user.id, role),
    auth: `Bearer ${signAccessToken(user.id, role)}`,
  };
}

export const IMG = 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800';

export async function createProduct(sellerId: string, overrides: Record<string, unknown> = {}) {
  counter += 1;
  const title = (overrides.title as string) ?? `Product ${counter}`;
  const brand = (overrides.brand as string) ?? 'Roadster';
  return Product.create({
    title,
    brand,
    slug: slugify(brand, title),
    category: 'Men',
    gender: 'Men',
    images: [IMG],
    price: 999,
    originalPrice: 1999,
    sizes: ['S', 'M', 'L'],
    stock: 10,
    sellerId,
    ...overrides,
  });
}

/** Cookie helper: pulls `refresh_token=...` out of a Set-Cookie header. */
export function getRefreshCookie(setCookie: string[] | string | undefined): string | undefined {
  const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return cookies.find(c => c.startsWith('refresh_token='))?.split(';')[0];
}
