import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { createProduct, createUser } from '../../test/helpers.js';
import { ListProductsQuery } from '../products/product.schema.js';
import {
  buildAutocompletePipeline,
  buildListPipeline,
  buildMetaPipelines,
  buildSearchOperator,
  PRODUCT_SEARCH_DEFINITION,
} from './atlasSearch.js';
import { getSearchEngine } from './searchEngine.js';

/*
 * Atlas Search needs an Atlas cluster, so CI can't execute $search. These tests pin down the pipelines
 * we send (filters, fuzziness, boosts, sorts) and that every field we query is actually mapped in the
 * index definition. A mismatch there fails silently on Atlas, returning no results instead of an error.
 */
const q = (qs: Record<string, string>) => ListProductsQuery.parse(qs);

type Clause = Record<string, Record<string, unknown>>;
const operator = (input: Record<string, string>, opts?: { includeBrands?: boolean }) =>
  buildSearchOperator(q(input), opts) as { compound: { must: Clause[]; filter: Clause[] } };

describe('Atlas Search pipelines', () => {
  it('weighted, typo-tolerant text matching across fields', () => {
    const { compound } = operator({ search: 'nkie shoes' });
    const should = (compound.must[0].compound as { should: Clause[] }).should;
    const byPath = Object.fromEntries(should.map(c => [c.text.path, c.text]));
    expect(Object.keys(byPath)).toEqual(['title', 'brand', 'subCategory', 'tags', 'description']);
    expect(byPath.title.fuzzy).toEqual({ maxEdits: 1, prefixLength: 1 });
    expect((byPath.title.score as { boost: { value: number } }).boost.value).toBeGreaterThan(
      (byPath.description.score as { boost: { value: number } }).boost.value,
    );
  });

  it('turns every UI filter into a non-scoring filter clause', () => {
    const { compound } = operator({
      search: 'shirt',
      category: 'Men',
      gender: 'Men',
      brands: 'Nike,Puma',
      maxPrice: '2000',
      discountMin: '30',
      minRating: '4',
    });
    expect(compound.filter).toEqual([
      { equals: { path: 'isActive', value: true } },
      { equals: { path: 'category', value: 'Men' } },
      { in: { path: 'gender', value: ['Men', 'Unisex'] } },
      { in: { path: 'brand', value: ['Nike', 'Puma'] } },
      { range: { path: 'price', lte: 2000 } },
      { range: { path: 'discountPercentage', gte: 30 } },
      { range: { path: 'rating', gte: 4 } },
    ]);
  });

  it('brand facet ignores the brand filter; total respects it', () => {
    const meta = buildMetaPipelines(q({ search: 'shirt', brands: 'Nike' }));
    expect(JSON.stringify(meta.total)).toContain('"brand","value":["Nike"]');
    expect(JSON.stringify(meta.facets)).not.toContain('["Nike"]');
  });

  it('explicit sorts run inside $search; relevance keeps the score order', () => {
    const [stage] = buildListPipeline(q({ search: 'shirt', sort: 'price-low-high' })) as {
      $search: { sort?: unknown };
    }[];
    expect(stage.$search.sort).toEqual({ price: 1 });
    const [rel] = buildListPipeline(q({ search: 'shirt' })) as { $search: { sort?: unknown } }[];
    expect(rel.$search.sort).toBeUndefined();
  });

  it('every queried path is mapped in the index definition (no silent misses on Atlas)', () => {
    const mapped = new Set(Object.keys(PRODUCT_SEARCH_DEFINITION.mappings.fields));
    const json = JSON.stringify([
      buildListPipeline(
        q({
          search: 'x',
          category: 'Men',
          gender: 'Men',
          brands: 'A',
          maxPrice: '1',
          discountMin: '1',
          minRating: '1',
          sort: 'newest',
        }),
      ),
      buildAutocompletePipeline('ni', 5),
      buildMetaPipelines(q({ search: 'x' })),
    ]);
    const paths = [...json.matchAll(/"path":"([^"]+)"/g)].map(m => m[1]);
    const sortFields = ['price', 'createdAt'];
    for (const p of [...paths, ...sortFields]) expect(mapped, `"${p}" is not mapped`).toContain(p);
  });
});

describe('native fallback (local MongoDB / CI)', () => {
  it('is selected automatically when Atlas Search is unavailable', () => {
    expect(getSearchEngine()).toBe('native');
  });

  it('suggestions return matching terms and product hits', async () => {
    const seller = await createUser('seller');
    await createProduct(seller.user.id, {
      title: 'Zephyr Running Shoes',
      brand: 'Zephyrion',
      subCategory: 'Zephyr Sports',
    });
    const res = await request(createApp()).get('/api/v1/products/suggest?q=zeph').expect(200);
    expect(res.body.data.terms).toEqual(expect.arrayContaining(['Zephyrion', 'Zephyr Sports']));
    expect(res.body.data.products[0]).toMatchObject({ title: 'Zephyr Running Shoes', brand: 'Zephyrion' });
    expect(res.body.data.products[0].slug).toBeDefined();
  });
});
