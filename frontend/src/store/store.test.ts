import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeStore } from './store';
import { sessionEnded, sessionStarted } from './slices/authSlice';
import { setFilters, setPage, toggleBrand } from './slices/filterSlice';
import { shopApi } from '@/api/shopApi';
import { productsApi, toProductQueryParams, PAGE_SIZE } from '@/api/productsApi';
import { initialFilters } from './slices/filterSlice';
import { PRICE_SLIDER } from '@/constants/catalog';
import type { User } from '@/types';

const user: User = {
  id: 'u1',
  name: 'John',
  email: 'john@example.com',
  role: 'user',
  addresses: [
    {
      id: 'a1',
      name: 'John',
      mobile: '9876543210',
      pincode: '560001',
      address: 'MG Road',
      locality: '',
      city: 'Bengaluru',
      state: 'KA',
      type: 'Home',
      isDefault: true,
    },
  ],
};

let store: ReturnType<typeof makeStore>;
beforeEach(() => {
  store = makeStore();
});

describe('filters → API query params', () => {
  it('omits defaults so equivalent filters share one cache key', () => {
    expect(toProductQueryParams(initialFilters, 1)).toEqual({ page: 1, limit: PAGE_SIZE, sort: 'relevance' });
  });

  it('maps every active filter; brands are sorted for a stable key', () => {
    const params = toProductQueryParams(
      {
        ...initialFilters,
        search: ' shirt ',
        category: 'Men',
        brands: ['Nike', 'HRX'],
        maxPrice: 2000,
        discountMin: 30,
        minRating: 4,
        sortBy: 'price-low-high',
      },
      3,
    );
    expect(params).toEqual({
      page: 3,
      limit: PAGE_SIZE,
      sort: 'price-low-high',
      search: 'shirt',
      category: 'Men',
      brands: 'HRX,Nike',
      maxPrice: 2000,
      discountMin: 30,
      minRating: 4,
    });
  });

  it('price at the slider max means "no price filter"', () => {
    expect(toProductQueryParams({ ...initialFilters, maxPrice: PRICE_SLIDER.max }, 1)).not.toHaveProperty(
      'maxPrice',
    );
  });

  it('changing any filter resets pagination to page 1', () => {
    store.dispatch(setPage(4));
    store.dispatch(setFilters({ category: 'Women' }));
    expect(store.getState().filter.page).toBe(1);
    store.dispatch(setPage(2));
    store.dispatch(toggleBrand('Nike'));
    expect(store.getState().filter.page).toBe(1);
  });
});

describe('session lifecycle', () => {
  it('sessionStarted stores the user + in-memory token; sessionEnded clears auth AND the cached user data', async () => {
    store.dispatch(sessionStarted({ user, accessToken: 'tok' }));
    expect(store.getState().auth).toMatchObject({ status: 'authenticated', accessToken: 'tok' });

    // Simulate a cached cart for this user.
    await store.dispatch(
      shopApi.util.upsertQueryData('getCart', undefined, {
        items: [],
        checkoutReady: false,
        summary: {
          itemCount: 0,
          totalMRP: 0,
          discountOnMRP: 0,
          subtotal: 0,
          couponCode: null,
          couponDiscount: 0,
          couponMessage: null,
          deliveryFee: 0,
          totalAmount: 0,
        },
      }),
    );
    expect(shopApi.endpoints.getCart.select()(store.getState()).data).toBeDefined();

    store.dispatch(sessionEnded());
    expect(store.getState().auth).toMatchObject({ user: null, accessToken: null, status: 'anonymous' });
    // The next person on this browser must not see the previous user's bag.
    expect(shopApi.endpoints.getCart.select()(store.getState()).data).toBeUndefined();
  });
});

describe('API client: silent token refresh', () => {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      if (url.pathname === '/api/v1/auth/refresh') {
        await new Promise(r => setTimeout(r, 20)); // keep the refresh in flight while other 401s arrive
        return json(200, { success: true, data: { user, accessToken: 'fresh', accessTokenExpiresIn: 900 } });
      }
      if (url.pathname === '/api/v1/products/mine') {
        return input.headers.get('Authorization') === 'Bearer fresh'
          ? json(200, { success: true, data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } })
          : json(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'Access token expired' } });
      }
      return json(404, {});
    });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('on 401 it refreshes ONCE for many concurrent requests, then retries them all', async () => {
    store.dispatch(sessionStarted({ user, accessToken: 'expired' }));

    const results = await Promise.all(
      [1, 2, 3].map(page => store.dispatch(productsApi.endpoints.getMyProducts.initiate({ page }))),
    );

    expect(results.every(r => r.isSuccess)).toBe(true);
    const refreshCalls = fetchMock.mock.calls.filter(([req]) =>
      new URL((req as Request).url).pathname.endsWith('/auth/refresh'),
    );
    expect(refreshCalls).toHaveLength(1);
    expect(store.getState().auth.accessToken).toBe('fresh');
  });

  it('ends the session when the refresh fails', async () => {
    fetchMock.mockImplementation(async () =>
      json(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'nope' } }),
    );
    store.dispatch(sessionStarted({ user, accessToken: 'expired' }));
    const result = await store.dispatch(productsApi.endpoints.getMyProducts.initiate({ page: 1 }));
    // The session listener wipes the API cache on sessionEnded, so the request never resolves as a success.
    expect(result.isSuccess).toBe(false);
    expect(store.getState().auth.status).toBe('anonymous');
  });
});
