import type { AnalyticsOverview, Product } from '@/types';
import { baseApi, unwrap } from './baseApi';

export const analyticsApi = baseApi.injectEndpoints({
  endpoints: build => ({
    getAnalyticsOverview: build.query<AnalyticsOverview, { scope: 'store' | 'seller'; days: number }>({
      query: ({ scope, days }) => ({
        url: scope === 'store' ? '/admin/analytics/overview' : '/seller/analytics/overview',
        params: { days },
      }),
      transformResponse: unwrap<AnalyticsOverview>,
      // Status changes and new orders move the numbers.
      providesTags: ['Orders'],
      keepUnusedDataFor: 120,
    }),
    getTrendingProducts: build.query<
      (Product & { unitsSold: number })[],
      { days?: number; limit?: number } | void
    >({
      query: (args = {}) => ({
        url: '/products/trending',
        params: { days: args?.days ?? 7, limit: args?.limit ?? 8 },
      }),
      transformResponse: unwrap<(Product & { unitsSold: number })[]>,
      keepUnusedDataFor: 300,
    }),
  }),
});

export const { useGetAnalyticsOverviewQuery, useGetTrendingProductsQuery } = analyticsApi;
