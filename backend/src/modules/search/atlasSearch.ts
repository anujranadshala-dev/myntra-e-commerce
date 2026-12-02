import type { PipelineStage } from 'mongoose';
import type { ListProductsInput } from '../products/product.schema.js';

/**
 * Atlas Search (Lucene) for products. Used for free-text search and autocomplete when the
 * cluster has the index below. Plain filtered browsing (no search text) keeps using the
 * B-tree indexes in product.model.ts, which are faster for exact filters + sorts.
 */
export const PRODUCT_SEARCH_INDEX = 'products_search';

const autocomplete = {
  type: 'autocomplete',
  tokenization: 'edgeGram',
  minGrams: 2,
  maxGrams: 15,
  foldDiacritics: true,
};

/** Index definition. Kept in code so it's versioned and reviewed like a migration (see scripts/search-indexes.ts). */
export const PRODUCT_SEARCH_DEFINITION = {
  mappings: {
    dynamic: false,
    fields: {
      // Full-text (stemmed English) + edge-gram autocomplete on the same field.
      title: [{ type: 'string', analyzer: 'lucene.english' }, autocomplete],
      // brand: text search + autocomplete + exact token (for the brand filter and the brand facet).
      brand: [{ type: 'string' }, autocomplete, { type: 'token' }],
      subCategory: [{ type: 'string' }, autocomplete],
      tags: { type: 'string' },
      description: { type: 'string', analyzer: 'lucene.english' },
      // Exact-match / range fields used by filters and sorts inside $search.
      category: { type: 'token' },
      gender: { type: 'token' },
      isActive: { type: 'boolean' },
      price: { type: 'number' },
      discountPercentage: { type: 'number' },
      rating: { type: 'number' },
      ratingsCount: { type: 'number' },
      createdAt: { type: 'date' },
    },
  },
} as const;

type Clause = Record<string, unknown>;

/** Filters go in `filter` (they constrain results without affecting the relevance score). */
function buildFilters(q: ListProductsInput, includeBrands: boolean): Clause[] {
  const filters: Clause[] = [{ equals: { path: 'isActive', value: true } }];
  if (q.category) filters.push({ equals: { path: 'category', value: q.category } });
  if (q.gender) {
    const genders = q.gender === 'Men' || q.gender === 'Women' ? [q.gender, 'Unisex'] : [q.gender];
    filters.push({ in: { path: 'gender', value: genders } });
  }
  if (includeBrands && q.brands?.length) filters.push({ in: { path: 'brand', value: q.brands } });
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    filters.push({
      range: {
        path: 'price',
        ...(q.minPrice !== undefined ? { gte: q.minPrice } : {}),
        ...(q.maxPrice !== undefined ? { lte: q.maxPrice } : {}),
      },
    });
  }
  if (q.discountMin) filters.push({ range: { path: 'discountPercentage', gte: q.discountMin } });
  if (q.minRating) filters.push({ range: { path: 'rating', gte: q.minRating } });
  return filters;
}

/**
 * Relevance: a match in the title outweighs a brand match, which outweighs tags or description.
 * `fuzzy` tolerates one typo after the first character ("nkie" → Nike, "jakcet" → jacket).
 */
export function buildSearchOperator(q: ListProductsInput, { includeBrands = true } = {}): Clause {
  const text = (path: string, boost: number) => ({
    text: {
      query: q.search,
      path,
      fuzzy: { maxEdits: 1, prefixLength: 1 },
      score: { boost: { value: boost } },
    },
  });
  return {
    compound: {
      must: [
        {
          compound: {
            should: [
              text('title', 6),
              text('brand', 5),
              text('subCategory', 3),
              text('tags', 2),
              text('description', 1),
            ],
            minimumShouldMatch: 1,
          },
        },
      ],
      filter: buildFilters(q, includeBrands),
    },
  };
}

/** Explicit sorts run inside $search (on indexed number/date fields). "relevance" keeps the score order. */
export function buildSearchSort(sort: ListProductsInput['sort']): Record<string, unknown> | undefined {
  switch (sort) {
    case 'price-low-high':
      return { price: 1 };
    case 'price-high-low':
      return { price: -1 };
    case 'newest':
      return { createdAt: -1 };
    case 'discount':
      return { discountPercentage: -1 };
    case 'rating':
      return { rating: -1 };
    case 'popularity':
      return { ratingsCount: -1 };
    default:
      return undefined;
  }
}

export function buildListPipeline(q: ListProductsInput): PipelineStage[] {
  const sort = buildSearchSort(q.sort);
  return [
    {
      $search: {
        index: PRODUCT_SEARCH_INDEX,
        ...buildSearchOperator(q),
        ...(sort ? { sort } : {}),
      },
    } as PipelineStage,
    { $skip: (q.page - 1) * q.limit },
    { $limit: q.limit },
  ];
}

/** Total count + brand facet in one $searchMeta call. The facet ignores the brand filter, like the native path. */
export function buildMetaPipelines(q: ListProductsInput): {
  total: PipelineStage[];
  facets: PipelineStage[];
} {
  return {
    total: [
      {
        $searchMeta: { index: PRODUCT_SEARCH_INDEX, ...buildSearchOperator(q), count: { type: 'total' } },
      } as PipelineStage,
    ],
    facets: [
      {
        $searchMeta: {
          index: PRODUCT_SEARCH_INDEX,
          facet: {
            operator: buildSearchOperator(q, { includeBrands: false }),
            facets: { brands: { type: 'string', path: 'brand', numBuckets: 50 } },
          },
        },
      } as PipelineStage,
    ],
  };
}

/** Search-as-you-type: edge-gram autocomplete with one typo allowed, active products only. */
export function buildAutocompletePipeline(term: string, limit: number): PipelineStage[] {
  const ac = (path: string, boost: number) => ({
    autocomplete: {
      query: term,
      path,
      fuzzy: { maxEdits: 1, prefixLength: 1 },
      score: { boost: { value: boost } },
    },
  });
  return [
    {
      $search: {
        index: PRODUCT_SEARCH_INDEX,
        compound: {
          should: [ac('brand', 4), ac('subCategory', 3), ac('title', 2)],
          minimumShouldMatch: 1,
          filter: [{ equals: { path: 'isActive', value: true } }],
        },
      },
    } as PipelineStage,
    { $limit: limit },
    { $project: { title: 1, brand: 1, subCategory: 1, slug: 1, price: 1, image: { $first: '$images' } } },
  ];
}
