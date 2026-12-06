import type {
  Address,
  Cart,
  Coupon,
  Order,
  PageMeta,
  PaymentInstructions,
  PaymentMethod,
  SellerOrder,
  Wishlist,
} from '@/types';
import { baseApi, unwrap } from './baseApi';

export type AddressInput = Omit<Address, 'id' | 'isDefault'> & { isDefault?: boolean };

export interface PlaceOrderResult {
  order: Order;
  payment: PaymentInstructions | null;
}

export interface GatewayResult {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

/**
 * Cart, wishlist, addresses, orders and payments.
 * Cart and address mutations return the full updated resource, which is written straight into the cache.
 */
export const shopApi = baseApi.injectEndpoints({
  endpoints: build => ({
    // ---------------- Cart ----------------
    getCart: build.query<Cart, void>({
      query: () => '/cart',
      transformResponse: unwrap<Cart>,
      providesTags: ['Cart'],
    }),
    addToCart: build.mutation<Cart, { productId: string; size: string; quantity?: number }>({
      query: body => ({ url: '/cart/items', method: 'POST', body }),
      transformResponse: unwrap<Cart>,
      onQueryStarted: writeCart,
    }),
    updateCartItem: build.mutation<Cart, { itemId: string; quantity: number }>({
      query: ({ itemId, quantity }) => ({
        url: `/cart/items/${itemId}`,
        method: 'PATCH',
        body: { quantity },
      }),
      transformResponse: unwrap<Cart>,
      onQueryStarted: writeCart,
    }),
    removeCartItem: build.mutation<Cart, string>({
      query: itemId => ({ url: `/cart/items/${itemId}`, method: 'DELETE' }),
      transformResponse: unwrap<Cart>,
      onQueryStarted: writeCart,
    }),
    applyCoupon: build.mutation<Cart, string>({
      query: code => ({ url: '/cart/coupon', method: 'POST', body: { code } }),
      transformResponse: unwrap<Cart>,
      onQueryStarted: writeCart,
    }),
    removeCoupon: build.mutation<Cart, void>({
      query: () => ({ url: '/cart/coupon', method: 'DELETE' }),
      transformResponse: unwrap<Cart>,
      onQueryStarted: writeCart,
    }),
    getCoupons: build.query<Coupon[], void>({
      query: () => '/coupons',
      transformResponse: unwrap<Coupon[]>,
      keepUnusedDataFor: 3600,
    }),

    // ---------------- Wishlist (optimistic) ----------------
    getWishlist: build.query<Wishlist, void>({
      query: () => '/wishlist',
      transformResponse: unwrap<Wishlist>,
      providesTags: ['Wishlist'],
    }),
    setWishlisted: build.mutation<Wishlist, { productId: string; wishlisted: boolean }>({
      query: ({ productId, wishlisted }) => ({
        url: `/wishlist/${productId}`,
        method: wishlisted ? 'PUT' : 'DELETE',
      }),
      transformResponse: unwrap<Wishlist>,
      // Optimistic: flip the heart immediately and roll back if the request fails.
      async onQueryStarted({ productId, wishlisted }, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          shopApi.util.updateQueryData('getWishlist', undefined, draft => {
            draft.productIds = wishlisted
              ? [productId, ...draft.productIds.filter(id => id !== productId)]
              : draft.productIds.filter(id => id !== productId);
            if (!wishlisted) draft.products = draft.products.filter(p => p.id !== productId);
          }),
        );
        try {
          const { data } = await queryFulfilled;
          dispatch(shopApi.util.upsertQueryData('getWishlist', undefined, data));
        } catch {
          patch.undo();
        }
      },
    }),

    // ---------------- Addresses ----------------
    getAddresses: build.query<Address[], void>({
      query: () => '/users/me/addresses',
      transformResponse: unwrap<Address[]>,
      providesTags: ['Addresses'],
    }),
    addAddress: build.mutation<Address[], AddressInput>({
      query: body => ({ url: '/users/me/addresses', method: 'POST', body }),
      transformResponse: unwrap<Address[]>,
      onQueryStarted: writeAddresses,
    }),
    updateAddress: build.mutation<Address[], { id: string } & AddressInput>({
      query: ({ id, ...body }) => ({ url: `/users/me/addresses/${id}`, method: 'PUT', body }),
      transformResponse: unwrap<Address[]>,
      onQueryStarted: writeAddresses,
    }),
    deleteAddress: build.mutation<Address[], string>({
      query: id => ({ url: `/users/me/addresses/${id}`, method: 'DELETE' }),
      transformResponse: unwrap<Address[]>,
      onQueryStarted: writeAddresses,
    }),

    // ---------------- Orders & payments ----------------
    placeOrder: build.mutation<
      PlaceOrderResult,
      { addressId: string; paymentMethod: PaymentMethod; idempotencyKey: string }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: '/orders',
        method: 'POST',
        body,
        headers: { 'Idempotency-Key': idempotencyKey },
      }),
      transformResponse: unwrap<PlaceOrderResult>,
      // COD empties the bag server-side, and stock changed.
      invalidatesTags: ['Cart', 'Orders', 'ProductList'],
    }),
    verifyPayment: build.mutation<Order, { orderId: string } & GatewayResult>({
      query: ({ orderId, ...body }) => ({ url: `/orders/${orderId}/verify-payment`, method: 'POST', body }),
      transformResponse: unwrap<Order>,
      invalidatesTags: ['Cart', 'Orders'],
    }),
    /** Dev-only stand-in for the gateway's hosted checkout (used when the API runs without Razorpay keys). */
    mockGatewayPay: build.mutation<
      GatewayResult,
      { providerOrderId: string; outcome: 'success' | 'failure' }
    >({
      query: body => ({ url: '/payments/mock/pay', method: 'POST', body }),
      transformResponse: unwrap<GatewayResult>,
    }),
    getMyOrders: build.query<{ items: Order[]; meta: PageMeta }, number | void>({
      query: (page = 1) => ({ url: '/orders', params: { page, limit: 10 } }),
      transformResponse: (res: { data: Order[]; meta: PageMeta }) => ({ items: res.data, meta: res.meta }),
      providesTags: ['Orders'],
    }),
    getOrder: build.query<PlaceOrderResult, string>({
      query: id => `/orders/${id}`,
      transformResponse: unwrap<PlaceOrderResult>,
      providesTags: ['Orders'],
    }),
    cancelOrder: build.mutation<Order, { orderId: string; reason?: string }>({
      query: ({ orderId, reason }) => ({
        url: `/orders/${orderId}/cancel`,
        method: 'POST',
        body: { reason },
      }),
      transformResponse: unwrap<Order>,
      invalidatesTags: ['Orders', 'ProductList'],
    }),

    // ---------------- Admin ----------------
    getAdminOrders: build.query<
      { items: Order[]; meta: PageMeta },
      { page?: number; status?: string; paymentStatus?: string; q?: string } | void
    >({
      query: (args = {}) => ({
        url: '/admin/orders',
        params: {
          page: args?.page ?? 1,
          limit: 10,
          ...(args?.status ? { status: args.status } : {}),
          ...(args?.paymentStatus ? { paymentStatus: args.paymentStatus } : {}),
          ...(args?.q ? { q: args.q } : {}),
        },
      }),
      transformResponse: (res: { data: Order[]; meta: PageMeta }) => ({ items: res.data, meta: res.meta }),
      providesTags: ['Orders'],
    }),
    /** Orders containing the seller's products, trimmed to their own line items (read-only). */
    getSellerOrders: build.query<
      { items: SellerOrder[]; meta: PageMeta },
      { page?: number; status?: string } | void
    >({
      query: (args = {}) => ({
        url: '/seller/orders',
        params: { page: args?.page ?? 1, limit: 10, ...(args?.status ? { status: args.status } : {}) },
      }),
      transformResponse: (res: { data: SellerOrder[]; meta: PageMeta }) => ({
        items: res.data,
        meta: res.meta,
      }),
      providesTags: ['Orders'],
    }),
    updateOrderStatus: build.mutation<Order, { orderId: string; status: string; note?: string }>({
      query: ({ orderId, ...body }) => ({ url: `/admin/orders/${orderId}/status`, method: 'PATCH', body }),
      transformResponse: unwrap<Order>,
      invalidatesTags: ['Orders'],
    }),
  }),
});

async function writeCart(
  _arg: unknown,
  {
    dispatch,
    queryFulfilled,
  }: { dispatch: (a: unknown) => unknown; queryFulfilled: Promise<{ data: Cart }> },
) {
  try {
    const { data } = await queryFulfilled;
    dispatch(shopApi.util.upsertQueryData('getCart', undefined, data));
  } catch {
    // Errors are surfaced by the calling component.
  }
}

async function writeAddresses(
  _arg: unknown,
  {
    dispatch,
    queryFulfilled,
  }: { dispatch: (a: unknown) => unknown; queryFulfilled: Promise<{ data: Address[] }> },
) {
  try {
    const { data } = await queryFulfilled;
    dispatch(shopApi.util.upsertQueryData('getAddresses', undefined, data));
  } catch {
    // handled by caller
  }
}

export const {
  useGetCartQuery,
  useAddToCartMutation,
  useUpdateCartItemMutation,
  useRemoveCartItemMutation,
  useApplyCouponMutation,
  useRemoveCouponMutation,
  useGetCouponsQuery,
  useGetWishlistQuery,
  useSetWishlistedMutation,
  useGetAddressesQuery,
  useAddAddressMutation,
  useUpdateAddressMutation,
  useDeleteAddressMutation,
  usePlaceOrderMutation,
  useVerifyPaymentMutation,
  useMockGatewayPayMutation,
  useGetMyOrdersQuery,
  useCancelOrderMutation,
  useGetAdminOrdersQuery,
  useGetSellerOrdersQuery,
  useUpdateOrderStatusMutation,
} = shopApi;
