import type { FilterState, Product, ProductInput } from '@/types';
import { PRICE_SLIDER } from '@/constants/catalog';
import { baseApi, unwrap } from './baseApi';

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ProductListResponse {
  items: Product[];
  meta: PageMeta & { facets: { brands: { name: string; count: number }[] } };
}

export const PAGE_SIZE = 24;

/**
 * UI filter state → API query params. Defaults are omitted, so equivalent filters produce
 * identical cache keys and RTK Query can serve them from cache.
 */
export function toProductQueryParams(f: FilterState, page: number): Record<string, string | number> {
  const p: Record<string, string | number> = { page, limit: PAGE_SIZE, sort: f.sortBy };
  if (f.search.trim()) p.search = f.search.trim();
  if (f.category !== 'All') p.category = f.category;
  if (f.gender !== 'All') p.gender = f.gender;
  if (f.brands.length) p.brands = [...f.brands].sort().join(',');
  if (f.maxPrice < PRICE_SLIDER.max) p.maxPrice = f.maxPrice;
  if (f.discountMin > 0) p.discountMin = f.discountMin;
  if (f.minRating > 0) p.minRating = f.minRating;
  return p;
}

export const productsApi = baseApi.injectEndpoints({
  endpoints: build => ({
    getProducts: build.query<ProductListResponse, Record<string, string | number>>({
      query: params => ({ url: '/products', params }),
      transformResponse: (res: { data: Product[]; meta: ProductListResponse['meta'] }) => ({
        items: res.data,
        meta: res.meta,
      }),
      providesTags: result => [
        'ProductList',
        ...(result?.items.map(p => ({ type: 'Product' as const, id: p.id })) ?? []),
      ],
    }),
    getProduct: build.query<Product, string>({
      query: id => `/products/${encodeURIComponent(id)}`,
      transformResponse: unwrap<Product>,
      providesTags: (_r, _e, id) => [{ type: 'Product', id }],
    }),
    getMyProducts: build.query<{ items: Product[]; meta: PageMeta }, number | void>({
      query: (page = 1) => ({ url: '/products/mine', params: { page, limit: 100 } }),
      transformResponse: (res: { data: Product[]; meta: PageMeta }) => ({ items: res.data, meta: res.meta }),
      providesTags: ['ProductList'],
    }),
    suggest: build.query<string[], string>({
      query: q => ({ url: '/products/suggest', params: { q } }),
      transformResponse: unwrap<string[]>,
      keepUnusedDataFor: 300,
    }),
    createProduct: build.mutation<Product, ProductInput>({
      query: body => ({ url: '/products', method: 'POST', body }),
      transformResponse: unwrap<Product>,
      invalidatesTags: ['ProductList'],
    }),
    updateProduct: build.mutation<Product, { id: string } & Partial<ProductInput>>({
      query: ({ id, ...body }) => ({ url: `/products/${id}`, method: 'PATCH', body }),
      transformResponse: unwrap<Product>,
      invalidatesTags: (_r, _e, { id }) => [{ type: 'Product', id }, 'ProductList'],
    }),
    deleteProduct: build.mutation<void, string>({
      query: id => ({ url: `/products/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Product', id }, 'ProductList'],
    }),
  }),
});

export const {
  useGetProductsQuery,
  useGetProductQuery,
  useGetMyProductsQuery,
  useSuggestQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,
} = productsApi;
