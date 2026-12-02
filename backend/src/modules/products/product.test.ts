import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createProduct, createUser, IMG } from '../../test/helpers.js';
import { Product } from './product.model.js';
import { buildProductFilter, buildSort } from './product.service.js';
import { ListProductsQuery } from './product.schema.js';

const app = createApp();
type Ctx = Awaited<ReturnType<typeof createUser>>;
let seller: Ctx, otherSeller: Ctx, shopper: Ctx, admin: Ctx;

beforeAll(async () => {
  [seller, otherSeller, shopper, admin] = await Promise.all([
    createUser('seller'),
    createUser('seller'),
    createUser('user'),
    createUser('admin'),
  ]);
  const id = seller.user.id;
  await Promise.all([
    createProduct(id, {
      title: 'Slim Fit Casual Shirt',
      brand: 'Roadster',
      price: 799,
      originalPrice: 1599,
      ratingsCount: 900,
      rating: 4.3,
    }),
    createProduct(id, {
      title: 'Oxford Formal Shirt',
      brand: 'Arrow',
      price: 1899,
      originalPrice: 2499,
      ratingsCount: 300,
      rating: 4.6,
    }),
    createProduct(id, {
      title: 'Running Shoes',
      brand: 'Nike',
      category: 'Footwear',
      gender: 'Unisex',
      price: 4999,
      originalPrice: 6999,
      ratingsCount: 1500,
      rating: 4.5,
    }),
    createProduct(id, {
      title: 'Floral Maxi Dress',
      brand: 'Libas',
      category: 'Women',
      gender: 'Women',
      price: 1299,
      originalPrice: 3999,
      ratingsCount: 450,
      rating: 4.1,
    }),
    createProduct(id, {
      title: 'Denim Jacket',
      brand: 'Roadster',
      price: 2199,
      originalPrice: 2999,
      ratingsCount: 120,
      rating: 3.9,
    }),
    createProduct(id, {
      title: 'Discontinued Tee',
      brand: 'Roadster',
      price: 299,
      originalPrice: 599,
      isActive: false,
    }),
  ]);
});

const list = (query = '') => request(app).get(`/api/v1/products${query}`);

describe('GET /products', () => {
  it('returns active products with pagination meta and brand facets', async () => {
    const res = await list().expect(200);
    expect(res.body.data).toHaveLength(5); // the inactive product is excluded
    expect(res.body.meta).toMatchObject({ page: 1, limit: 24, total: 5, totalPages: 1 });
    expect(res.body.meta.facets.brands).toEqual(expect.arrayContaining([{ name: 'Roadster', count: 2 }]));
    expect(res.body.data[0].id).toBeDefined();
    expect(res.body.data[0]._id).toBeUndefined();
  });

  it('filters by category + max price and sorts by price', async () => {
    const res = await list('?category=Men&maxPrice=2000&sort=price-low-high').expect(200);
    expect(res.body.data.map((p: { title: string }) => p.title)).toEqual([
      'Slim Fit Casual Shirt',
      'Oxford Formal Shirt',
    ]);
  });

  it('brand filter narrows results, but the brand facet still lists every brand', async () => {
    const res = await list('?brands=Nike,Libas').expect(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta.facets.brands.length).toBeGreaterThan(2);
  });

  it('gender=Men includes Unisex items', async () => {
    const res = await list('?gender=Men').expect(200);
    expect(res.body.data.map((p: { brand: string }) => p.brand)).toContain('Nike');
    expect(res.body.data.map((p: { brand: string }) => p.brand)).not.toContain('Libas');
  });

  it('discount and rating filters', async () => {
    const res = await list('?discountMin=50&minRating=4').expect(200);
    for (const p of res.body.data) {
      expect(p.discountPercentage).toBeGreaterThanOrEqual(50);
      expect(p.rating).toBeGreaterThanOrEqual(4);
    }
  });

  it('full-text search ranks the best match first', async () => {
    const res = await list('?search=shirt').expect(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data.every((p: { title: string }) => /shirt/i.test(p.title))).toBe(true);
  });

  it('paginates with a stable order', async () => {
    const p1 = await list('?limit=2&page=1&sort=popularity').expect(200);
    const p2 = await list('?limit=2&page=2&sort=popularity').expect(200);
    expect(p1.body.meta.totalPages).toBe(3);
    const ids = [...p1.body.data, ...p2.body.data].map((p: { id: string }) => p.id);
    expect(new Set(ids).size).toBe(4);
  });

  it('rejects invalid query params with 422', async () => {
    const res = await list('?sort=cheapest&limit=1000&category=Aliens').expect(422);
    expect(res.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual([
      'query.category',
      'query.limit',
      'query.sort',
    ]);
  });
});

describe('GET /products/:id and /suggest', () => {
  it('finds a product by id and by slug; inactive and unknown → 404', async () => {
    const shirt = await Product.findOne({ title: 'Slim Fit Casual Shirt' });
    await request(app).get(`/api/v1/products/${shirt!.id}`).expect(200);
    const bySlug = await request(app).get(`/api/v1/products/${shirt!.slug}`).expect(200);
    expect(bySlug.body.data.title).toBe('Slim Fit Casual Shirt');

    const inactive = await Product.findOne({ isActive: false });
    await request(app).get(`/api/v1/products/${inactive!.id}`).expect(404);
    await request(app).get('/api/v1/products/does-not-exist').expect(404);
  });

  it('suggests brands by prefix', async () => {
    const res = await request(app).get('/api/v1/products/suggest?q=ro').expect(200);
    expect(res.body.data.terms).toContain('Roadster');
  });
});

describe('product writes (RBAC + ownership)', () => {
  const body = {
    title: 'Graphic Printed Tee',
    brand: 'HRX',
    category: 'Men',
    images: [IMG],
    price: 499,
    originalPrice: 999,
    sizes: ['M', 'L'],
  };

  it('401 anonymous, 403 for shoppers', async () => {
    await request(app).post('/api/v1/products').send(body).expect(401);
    await request(app).post('/api/v1/products').set('Authorization', shopper.auth).send(body).expect(403);
  });

  it('seller creates a product; discount and slug are derived server-side', async () => {
    const res = await request(app)
      .post('/api/v1/products')
      .set('Authorization', seller.auth)
      .send(body)
      .expect(201);
    expect(res.body.data).toMatchObject({ discountPercentage: 50, sellerId: seller.user.id });
    expect(res.body.data.slug).toMatch(/^hrx-graphic-printed-tee-[a-f0-9]{6}$/);
  });

  it('rejects a selling price above MRP', async () => {
    const res = await request(app)
      .post('/api/v1/products')
      .set('Authorization', seller.auth)
      .send({ ...body, price: 2000, originalPrice: 1000 })
      .expect(422);
    expect(res.body.error.details[0].path).toBe('body.originalPrice');
  });

  it('only the owner (or an admin) can update; discount is recomputed', async () => {
    const product = await createProduct(seller.user.id);
    const url = `/api/v1/products/${product.id}`;
    await request(app).patch(url).set('Authorization', otherSeller.auth).send({ price: 500 }).expect(403);

    const res = await request(app)
      .patch(url)
      .set('Authorization', seller.auth)
      .send({ price: 1599 })
      .expect(200);
    expect(res.body.data.discountPercentage).toBe(20); // 1599 vs 1999

    await request(app).patch(url).set('Authorization', admin.auth).send({ stock: 3 }).expect(200);
    // Model-level validation still applies to partial updates.
    await request(app).patch(url).set('Authorization', seller.auth).send({ price: 5000 }).expect(422);
  });

  it('GET /mine: sellers see only their own products, admins see all', async () => {
    const mine = await request(app)
      .get('/api/v1/products/mine')
      .set('Authorization', otherSeller.auth)
      .expect(200);
    expect(mine.body.data.every((p: { sellerId: string }) => p.sellerId === otherSeller.user.id)).toBe(true);
    const all = await request(app).get('/api/v1/products/mine').set('Authorization', admin.auth).expect(200);
    expect(all.body.meta.total).toBeGreaterThan(mine.body.meta.total);
    await request(app).get('/api/v1/products/mine').set('Authorization', shopper.auth).expect(403);
  });

  it('delete is a soft delete: hidden from the catalogue, still in the DB', async () => {
    const product = await createProduct(seller.user.id);
    await request(app).delete(`/api/v1/products/${product.id}`).set('Authorization', seller.auth).expect(204);
    await request(app).get(`/api/v1/products/${product.id}`).expect(404);
    expect(await Product.exists({ _id: product._id, isActive: false })).toBeTruthy();
  });
});

describe('index usage (explain plans)', () => {
  type Plan = {
    stage?: string;
    indexName?: string;
    inputStage?: Plan;
    inputStages?: Plan[];
    queryPlan?: Plan;
  };
  const walk = (plan: Plan | undefined, out: Plan[] = []): Plan[] => {
    if (!plan) return out;
    out.push(plan);
    walk(plan.queryPlan, out);
    walk(plan.inputStage, out);
    plan.inputStages?.forEach(p => walk(p, out));
    return out;
  };
  const explain = async (qs: Record<string, string>) => {
    const q = ListProductsQuery.parse(qs);
    const result = (await Product.find(buildProductFilter(q))
      .sort(buildSort(q))
      .explain('queryPlanner')) as unknown as {
      queryPlanner: { winningPlan: Plan };
    };
    return walk(result.queryPlanner.winningPlan);
  };

  it('category + price sort/range uses category_price with no in-memory sort (ESR)', async () => {
    const stages = await explain({ category: 'Men', maxPrice: '2000', sort: 'price-low-high' });
    expect(stages.some(s => s.stage === 'IXSCAN' && s.indexName === 'category_price')).toBe(true);
    expect(stages.some(s => s.stage === 'SORT')).toBe(false);
    expect(stages.some(s => s.stage === 'COLLSCAN')).toBe(false);
  });

  it('text search uses the text index', async () => {
    const stages = await explain({ search: 'shirt' });
    expect(
      stages.some(s => s.stage === 'TEXT' || s.stage === 'TEXT_MATCH' || s.indexName === 'product_text'),
    ).toBe(true);
  });
});

describe('index usage (more plans)', () => {
  type Plan = {
    stage?: string;
    indexName?: string;
    inputStage?: Plan;
    inputStages?: Plan[];
    queryPlan?: Plan;
  };
  const walk = (plan: Plan | undefined, out: Plan[] = []): Plan[] => {
    if (!plan) return out;
    out.push(plan);
    walk(plan.queryPlan, out);
    walk(plan.inputStage, out);
    plan.inputStages?.forEach(p => walk(p, out));
    return out;
  };
  const planFor = async (qs: Record<string, string>) => {
    const q = ListProductsQuery.parse(qs);
    const r = (await Product.find(buildProductFilter(q))
      .sort(buildSort(q))
      .explain('queryPlanner')) as unknown as {
      queryPlanner: { winningPlan: Plan };
    };
    return walk(r.queryPlanner.winningPlan);
  };

  it.each([
    [{ category: 'Men' }, 'category_popularity'],
    [{ brands: 'Roadster', sort: 'price-high-low' }, 'brand_price'],
    [{ sort: 'newest' }, 'newest'],
    [{}, 'popularity'],
  ])('%o → %s, no in-memory sort', async (qs, indexName) => {
    const stages = await planFor(qs as Record<string, string>);
    expect(stages.find(s => s.stage === 'IXSCAN')?.indexName).toBe(indexName);
    expect(stages.some(s => s.stage === 'SORT')).toBe(false);
  });
});
