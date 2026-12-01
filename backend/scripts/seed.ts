/**
 * Seeds demo users and a realistic catalogue (curated items + generated ones).
 *
 *   npm run seed                    # 2,000 products
 *   SEED_PRODUCTS=20000 npm run seed  # bigger catalogue for index/explain() demos
 *
 * Deterministic (seeded PRNG): every run produces the same catalogue, so screenshots and benchmarks are reproducible.
 * Refuses to run against NODE_ENV=production.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { User } from '../src/modules/users/user.model.js';
import { RefreshToken } from '../src/modules/auth/refreshToken.model.js';
import { Product, type CATEGORIES } from '../src/modules/products/product.model.js';
import { slugify } from '../src/modules/products/product.service.js';

type Category = (typeof CATEGORIES)[number];

if (env.NODE_ENV === 'production') {
  console.error('Refusing to seed a production database.');
  process.exit(1);
}

const TARGET = Number(process.env.SEED_PRODUCTS ?? 2000);

// ---------- deterministic PRNG (mulberry32) ----------
let seed = 20261201;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
const between = (min: number, max: number) => Math.floor(min + rand() * (max - min + 1));
const roundPrice = (n: number) => Math.max(99, Math.round(n / 50) * 50 - 1);

// ---------- catalogue templates ----------
interface Template {
  gender?: 'Men' | 'Women' | 'Unisex' | 'Kids';
  subCategory: string;
  nouns: string[];
  brands: string[];
  price: [number, number];
  sizes: string[];
}

const APPAREL = ['S', 'M', 'L', 'XL', 'XXL'];
const ADJECTIVES = [
  'Slim Fit',
  'Regular Fit',
  'Oversized',
  'Printed',
  'Solid',
  'Striped',
  'Textured',
  'Washed',
  'Relaxed',
  'Classic',
  'Graphic',
  'Premium',
];
const COLORS = [
  'Black',
  'White',
  'Navy',
  'Olive',
  'Maroon',
  'Beige',
  'Grey',
  'Mustard',
  'Teal',
  'Pink',
  'Blue',
  'Green',
];

const TEMPLATES: Record<Category, Template[]> = {
  Men: [
    {
      gender: 'Men',
      subCategory: 'Topwear',
      nouns: ['Casual Shirt', 'Polo T-shirt', 'Crew-Neck T-shirt', 'Formal Shirt', 'Henley T-shirt'],
      brands: ['Roadster', 'HRX', 'Arrow', 'Van Heusen', 'U.S. Polo Assn.', 'WROGN', 'Highlander'],
      price: [399, 2499],
      sizes: APPAREL,
    },
    {
      gender: 'Men',
      subCategory: 'Bottomwear',
      nouns: ['Slim Fit Jeans', 'Chinos', 'Joggers', 'Cargo Trousers', 'Shorts'],
      brands: ["Levi's", 'Roadster', 'Jack & Jones', 'Mufti', 'Spykar'],
      price: [599, 3999],
      sizes: ['28', '30', '32', '34', '36'],
    },
    {
      gender: 'Men',
      subCategory: 'Jackets',
      nouns: ['Bomber Jacket', 'Denim Jacket', 'Puffer Jacket', 'Sweatshirt', 'Hoodie'],
      brands: ['HRX', 'Roadster', 'Puma', 'Adidas', 'Monte Carlo'],
      price: [999, 5999],
      sizes: APPAREL,
    },
  ],
  Women: [
    {
      gender: 'Women',
      subCategory: 'Indianwear',
      nouns: ['Kurta Set', 'Anarkali Kurta', 'Saree', 'Straight Kurta', 'Lehenga Choli'],
      brands: ['Anouk', 'Libas', 'Biba', 'W', 'Sangria', 'Kalini'],
      price: [599, 6999],
      sizes: ['XS', 'S', 'M', 'L', 'XL'],
    },
    {
      gender: 'Women',
      subCategory: 'Westernwear',
      nouns: ['Maxi Dress', 'Top', 'Bodycon Dress', 'Shirt', 'Co-ord Set'],
      brands: ['ONLY', 'Vero Moda', 'SASSAFRAS', 'Tokyo Talkies', 'H&M', 'Mango'],
      price: [399, 3999],
      sizes: ['XS', 'S', 'M', 'L', 'XL'],
    },
    {
      gender: 'Women',
      subCategory: 'Bottomwear',
      nouns: ['Wide Leg Jeans', 'Palazzos', 'Skirt', 'Trousers', 'Leggings'],
      brands: ["Levi's", 'ONLY', 'Roadster', 'Go Colors', 'DressBerry'],
      price: [399, 3499],
      sizes: ['26', '28', '30', '32', '34'],
    },
  ],
  Kids: [
    {
      gender: 'Kids',
      subCategory: 'Boys Clothing',
      nouns: ['T-shirt', 'Shorts Set', 'Shirt', 'Joggers', 'Hoodie'],
      brands: ['Nautica Kids', 'H&M', 'YK', 'Allen Solly Junior', 'Pantaloons Junior'],
      price: [299, 1999],
      sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-11Y'],
    },
    {
      gender: 'Kids',
      subCategory: 'Girls Clothing',
      nouns: ['Frock', 'Dress', 'Top & Skirt Set', 'Jumpsuit', 'Leggings'],
      brands: ['YK', 'H&M', 'Cherry Crumble', 'Hopscotch', 'Gini & Jony'],
      price: [299, 2499],
      sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-11Y'],
    },
  ],
  Footwear: [
    {
      gender: 'Unisex',
      subCategory: 'Sports Shoes',
      nouns: ['Running Shoes', 'Training Shoes', 'Walking Shoes', 'Basketball Shoes'],
      brands: ['Nike', 'Adidas', 'Puma', 'ASICS', 'Skechers', 'Reebok', 'New Balance'],
      price: [1499, 12999],
      sizes: ['6', '7', '8', '9', '10', '11'],
    },
    {
      gender: 'Men',
      subCategory: 'Casual Shoes',
      nouns: ['Sneakers', 'Loafers', 'Boat Shoes', 'Chelsea Boots'],
      brands: ['Red Tape', 'Roadster', 'U.S. Polo Assn.', 'Bata', 'Woodland'],
      price: [999, 5999],
      sizes: ['6', '7', '8', '9', '10', '11'],
    },
    {
      gender: 'Women',
      subCategory: 'Heels & Flats',
      nouns: ['Block Heels', 'Flats', 'Sandals', 'Wedges', 'Mules'],
      brands: ['Mochi', 'Catwalk', 'Metro', 'DressBerry', 'Inc 5'],
      price: [599, 3999],
      sizes: ['3', '4', '5', '6', '7', '8'],
    },
  ],
  'Home & Living': [
    {
      subCategory: 'Lighting',
      nouns: ['Table Lamp', 'Floor Lamp', 'Pendant Light', 'String Lights'],
      brands: ['Home Centre', 'Philips', 'Pure Home + Living', 'Fabindia Home'],
      price: [499, 7999],
      sizes: ['One Size'],
    },
    {
      subCategory: 'Bed Linen',
      nouns: ['Bedsheet Set', 'Comforter', 'Pillow Covers', 'Dohar'],
      brands: ['Spaces', 'Bombay Dyeing', 'Home Centre', "D'Decor"],
      price: [599, 5999],
      sizes: ['Single', 'Double', 'King'],
    },
  ],
  Beauty: [
    {
      gender: 'Unisex',
      subCategory: 'Skincare',
      nouns: ['Face Serum', 'Sunscreen SPF 50', 'Moisturiser', 'Face Wash', 'Night Cream'],
      brands: ['MACCARON', 'Minimalist', 'The Derma Co', 'Plum', 'Cetaphil', 'Lakmé'],
      price: [249, 1999],
      sizes: ['30ml', '50ml', '100ml'],
    },
    {
      gender: 'Women',
      subCategory: 'Makeup',
      nouns: ['Matte Lipstick', 'Kajal', 'Foundation', 'Compact', 'Eyeliner'],
      brands: ['Lakmé', 'Maybelline', 'MAC', 'SUGAR', 'Nykaa Cosmetics'],
      price: [199, 2999],
      sizes: ['One Size'],
    },
  ],
};

const CATEGORY_GENDER: Partial<Record<Category, 'Men' | 'Women' | 'Kids'>> = {
  Men: 'Men',
  Women: 'Women',
  Kids: 'Kids',
};

// ---------- data ----------
type CuratedProduct = Record<string, unknown> & {
  category: Category;
  brand: string;
  title: string;
  images: string[];
};
const curated: CuratedProduct[] = JSON.parse(
  readFileSync(resolve(import.meta.dirname, 'seed-data/curated.json'), 'utf8'),
);

// Image pool per category, reused by generated products (no hot-linking random URLs that may 404).
const imagePool = new Map<Category, string[]>();
for (const p of curated) imagePool.set(p.category, [...(imagePool.get(p.category) ?? []), ...p.images]);

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();

function generateProduct(sellerId: mongoose.Types.ObjectId) {
  const category = pick(Object.keys(TEMPLATES) as Category[]);
  const t = pick(TEMPLATES[category]);
  const brand = pick(t.brands);
  const color = pick(COLORS);
  const title = `${t.gender && t.gender !== 'Unisex' ? `${t.gender} ` : ''}${color} ${pick(ADJECTIVES)} ${pick(t.nouns)}`;
  const price = roundPrice(between(t.price[0], t.price[1]));
  const discount = pick([0, 10, 20, 30, 40, 50, 60, 70]);
  const originalPrice = discount ? roundPrice(price / (1 - discount / 100)) : price;
  const createdAt = new Date(now - between(0, 180) * DAY - between(0, DAY));
  const images = [...(imagePool.get(category) ?? [])].sort(() => rand() - 0.5).slice(0, 2);

  return {
    title,
    brand,
    slug: slugify(brand, title),
    description: `${title} by ${brand}. ${color} colourway, made for everyday comfort and style.`,
    category,
    gender: t.gender,
    subCategory: t.subCategory,
    images,
    price,
    originalPrice,
    discountPercentage: Math.round(((originalPrice - price) / originalPrice) * 100),
    sizes: t.sizes,
    stock: between(0, 120),
    rating: Math.round((3 + rand() * 2) * 10) / 10,
    // Long-tailed popularity: most items have few ratings, a few have thousands.
    ratingsCount: Math.floor(Math.pow(rand(), 3) * 8000),
    isNewArrival: now - createdAt.getTime() < 30 * DAY,
    isTrending: rand() < 0.06,
    tags: [color, t.subCategory, pick(['Casual', 'Party', 'Festive', 'Work', 'Sports', 'Everyday'])],
    sellerId,
    isActive: true,
    createdAt,
    updatedAt: createdAt,
  };
}

async function main() {
  const started = performance.now();
  await connectDatabase(env.MONGODB_URI);
  console.log(`Seeding ${mongoose.connection.name}…`);

  await Promise.all([User.deleteMany({}), Product.deleteMany({}), RefreshToken.deleteMany({})]);
  await Promise.all([User.syncIndexes(), Product.syncIndexes(), RefreshToken.syncIndexes()]);

  const hash = (pw: string) => bcrypt.hash(pw, env.BCRYPT_ROUNDS);
  const [shopper, seller, admin] = await User.create([
    {
      name: 'John Doe',
      email: 'john@example.com',
      passwordHash: await hash('password123'),
      role: 'user',
      addresses: [
        {
          name: 'John Doe',
          mobile: '9876543210',
          pincode: '560001',
          address: '12, MG Road',
          locality: 'Ashok Nagar',
          city: 'Bengaluru',
          state: 'Karnataka',
          type: 'Home',
          isDefault: true,
        },
      ],
    },
    {
      name: 'Style Hub (Seller)',
      email: 'seller@example.com',
      passwordHash: await hash('seller1234'),
      role: 'seller',
    },
    { name: 'Admin', email: 'john@admin.com', passwordHash: await hash('admin1234'), role: 'admin' },
  ]);

  const curatedDocs = curated.map(p => ({
    ...p,
    gender: (p.gender as string | undefined) ?? CATEGORY_GENDER[p.category] ?? 'Unisex',
    slug: slugify(p.brand, p.title),
    sellerId: seller._id,
    isActive: true,
    createdAt: new Date(now - between(0, 20) * DAY),
  }));
  await Product.insertMany(curatedDocs);

  const BATCH = 1000;
  for (let done = curatedDocs.length; done < TARGET; done += BATCH) {
    const size = Math.min(BATCH, TARGET - done);
    await Product.insertMany(
      Array.from({ length: size }, () => generateProduct(rand() < 0.8 ? seller._id : admin._id)),
      { ordered: false, lean: true },
    );
  }

  const [products, brands] = await Promise.all([Product.countDocuments(), Product.distinct('brand')]);
  console.log(`\n✔ Seeded in ${Math.round(performance.now() - started)} ms`);
  console.log(
    `  ${products} products · ${brands.length} brands · indexes: ${(await Product.listIndexes()).length}`,
  );
  console.log('  Demo accounts:');
  console.log(`    shopper  ${shopper.email} / password123`);
  console.log(`    seller   ${seller.email} / seller1234`);
  console.log(`    admin    ${admin.email} / admin1234`);
  await disconnectDatabase();
}

main().catch(async err => {
  console.error(err);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
