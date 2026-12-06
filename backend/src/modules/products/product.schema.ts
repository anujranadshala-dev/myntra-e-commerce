import { errorResponse, registry, successEnvelope, z } from '../../docs/openapi.js';
import { CATEGORIES, GENDERS } from './product.model.js';

export const SORT_OPTIONS = [
  'relevance',
  'popularity',
  'newest',
  'price-low-high',
  'price-high-low',
  'discount',
  'rating',
] as const;

/** Comma-separated list in the query string → string[] ("Nike,Puma" → ["Nike", "Puma"]). */
const csv = z
  .string()
  .transform(v =>
    v
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.string().max(60)).max(20));

export const ListProductsQuery = z
  .object({
    search: z.string().trim().max(100).optional(),
    category: z.enum(CATEGORIES).optional(),
    gender: z.enum(GENDERS).optional(),
    brands: csv.optional().openapi({ type: 'string', example: 'Roadster,Nike' }),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    discountMin: z.coerce.number().int().min(0).max(99).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    sort: z.enum(SORT_OPTIONS).default('relevance'),
    page: z.coerce.number().int().min(1).max(500).default(1),
    limit: z.coerce.number().int().min(1).max(60).default(24),
  })
  .openapi('ListProductsQuery');

export type ListProductsInput = z.infer<typeof ListProductsQuery>;

const productFields = {
  title: z.string().trim().min(3).max(150),
  brand: z.string().trim().min(1).max(60),
  description: z.string().trim().max(2000).default(''),
  category: z.enum(CATEGORIES),
  gender: z.enum(GENDERS).optional(),
  subCategory: z.string().trim().max(60).optional(),
  images: z.array(z.url()).min(1).max(8),
  price: z.number().positive(),
  originalPrice: z.number().positive(),
  sizes: z.array(z.string().trim().min(1).max(10)).max(15).default([]),
  stock: z.number().int().min(0).default(0),
  tags: z.array(z.string().trim().max(30)).max(20).default([]),
  specifications: z.record(z.string(), z.string().max(200)).optional(),
  isNewArrival: z.boolean().optional(),
  isTrending: z.boolean().optional(),
};

export const CreateProductBody = z
  .object(productFields)
  .refine(p => p.originalPrice >= p.price, {
    path: ['originalPrice'],
    message: 'Original price (MRP) cannot be lower than the selling price',
  })
  .openapi('CreateProductRequest');

// The cross-field price check runs in the model hook on save, because a PATCH may send only one of the two prices.
export const UpdateProductBody = z
  .object(productFields)
  .partial()
  .refine(v => Object.keys(v).length > 0, 'Provide at least one field to update')
  .openapi('UpdateProductRequest');

export const ProductIdParams = z.object({ id: z.string().min(1).max(200) });
export const PageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const MyProductsQuery = PageQuery.extend({
  q: z.string().trim().max(60).optional(),
  scope: z.enum(['all', 'mine']).optional(),
});
export const SuggestQuery = z.object({ q: z.string().trim().min(1).max(50) });

export type CreateProductInput = z.infer<typeof CreateProductBody>;
export type UpdateProductInput = z.infer<typeof UpdateProductBody>;

// ---------- OpenAPI ----------

export const ProductSchema = z
  .object({
    id: z.string(),
    slug: z.string(),
    title: z.string(),
    brand: z.string(),
    description: z.string(),
    category: z.enum(CATEGORIES),
    gender: z.enum(GENDERS).optional(),
    subCategory: z.string().optional(),
    images: z.array(z.string()),
    price: z.number(),
    originalPrice: z.number(),
    discountPercentage: z.number(),
    sizes: z.array(z.string()),
    stock: z.number(),
    rating: z.number(),
    ratingsCount: z.number(),
    isNewArrival: z.boolean(),
    isTrending: z.boolean(),
    tags: z.array(z.string()),
    specifications: z.record(z.string(), z.string()).optional(),
    sellerId: z.string(),
    createdAt: z.string(),
  })
  .openapi('Product');

const ListMeta = z.object({
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  totalPages: z.number(),
  facets: z.object({ brands: z.array(z.object({ name: z.string(), count: z.number() })) }),
});

const json = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });
const sellerAuth = [{ bearerAuth: [] }];

registry.registerPath({
  method: 'get',
  path: '/products',
  tags: ['Products'],
  summary: 'Search, filter, sort and paginate products',
  description:
    'Returns `meta.facets.brands` (brand counts ignoring the brand filter itself) to build the filter sidebar.',
  request: { query: ListProductsQuery },
  responses: {
    200: {
      description: 'OK',
      ...json(successEnvelope(z.array(ProductSchema)).extend({ meta: ListMeta })),
    },
    422: errorResponse('Invalid query'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/products/suggest',
  tags: ['Products'],
  summary: 'Search-as-you-type: matching brands/sub-categories + top product hits',
  description: 'Atlas Search autocomplete (typo-tolerant) when available, otherwise prefix matching.',
  request: { query: SuggestQuery },
  responses: {
    200: {
      description: 'OK',
      ...json(
        successEnvelope(
          z.object({
            terms: z.array(z.string()),
            products: z.array(
              z.object({
                id: z.string(),
                slug: z.string(),
                title: z.string(),
                brand: z.string(),
                price: z.number(),
                image: z.string().optional(),
              }),
            ),
          }),
        ),
      ),
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/products/mine',
  tags: ['Products'],
  summary:
    'Dashboard products: a seller sees their own; an admin sees all (or only their own with scope=mine)',
  security: sellerAuth,
  request: { query: MyProductsQuery },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(z.array(ProductSchema))) },
    403: errorResponse('Not a seller/admin'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/products/{id}',
  tags: ['Products'],
  summary: 'Get one product by id or slug',
  request: { params: ProductIdParams },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(ProductSchema)) },
    404: errorResponse('Not found'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/products',
  tags: ['Products'],
  summary: 'Create a product (seller/admin)',
  security: sellerAuth,
  request: { body: json(CreateProductBody) },
  responses: {
    201: { description: 'Created', ...json(successEnvelope(ProductSchema)) },
    401: errorResponse('Not authenticated'),
    403: errorResponse('Not a seller/admin'),
    422: errorResponse('Validation failed'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/products/{id}',
  tags: ['Products'],
  summary: 'Update a product (owner seller or admin)',
  security: sellerAuth,
  request: { params: ProductIdParams, body: json(UpdateProductBody) },
  responses: {
    200: { description: 'OK', ...json(successEnvelope(ProductSchema)) },
    403: errorResponse('Not the owner'),
    404: errorResponse('Not found'),
  },
});

registry.registerPath({
  method: 'delete',
  path: '/products/{id}',
  tags: ['Products'],
  summary: 'Delete (deactivate) a product (owner seller or admin)',
  security: sellerAuth,
  request: { params: ProductIdParams },
  responses: {
    204: { description: 'Deleted' },
    403: errorResponse('Not the owner'),
    404: errorResponse('Not found'),
  },
});
