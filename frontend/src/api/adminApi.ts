import type { AdminOrder, AdminUser, AdminUserDetail, PageMeta, Role } from '@/types';
import { baseApi, unwrap } from './baseApi';

/** Admin-only endpoints: accounts, order details and refunds. */
export const adminApi = baseApi.injectEndpoints({
  endpoints: build => ({
    getAdminUsers: build.query<
      { items: AdminUser[]; meta: PageMeta },
      { page?: number; q?: string; role?: Role; blocked?: boolean }
    >({
      query: ({ page = 1, q, role, blocked }) => ({
        url: '/admin/users',
        params: {
          page,
          limit: 15,
          ...(q ? { q } : {}),
          ...(role ? { role } : {}),
          ...(blocked !== undefined ? { blocked: String(blocked) } : {}),
        },
      }),
      transformResponse: (res: { data: AdminUser[]; meta: PageMeta }) => ({
        items: res.data,
        meta: res.meta,
      }),
      providesTags: ['AdminUsers'],
    }),
    getAdminUser: build.query<AdminUserDetail, string>({
      query: id => `/admin/users/${id}`,
      transformResponse: unwrap<AdminUserDetail>,
      providesTags: ['AdminUsers'],
    }),
    updateAdminUser: build.mutation<
      AdminUserDetail,
      { id: string; role?: 'user' | 'seller'; isBlocked?: boolean }
    >({
      query: ({ id, ...body }) => ({ url: `/admin/users/${id}`, method: 'PATCH', body }),
      transformResponse: unwrap<AdminUserDetail>,
      invalidatesTags: ['AdminUsers'],
    }),
    getAdminOrder: build.query<AdminOrder, string>({
      query: id => `/admin/orders/${id}`,
      transformResponse: unwrap<AdminOrder>,
      providesTags: ['Orders'],
    }),
    markRefunded: build.mutation<AdminOrder, { id: string; reference?: string }>({
      query: ({ id, reference }) => ({
        url: `/admin/orders/${id}/refund`,
        method: 'POST',
        body: reference ? { reference } : {},
      }),
      transformResponse: unwrap<AdminOrder>,
      invalidatesTags: ['Orders'],
    }),
  }),
});

export const {
  useGetAdminUsersQuery,
  useGetAdminUserQuery,
  useUpdateAdminUserMutation,
  useGetAdminOrderQuery,
  useMarkRefundedMutation,
} = adminApi;
