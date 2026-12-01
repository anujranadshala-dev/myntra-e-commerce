import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeStore } from './store';
import { sessionEnded, sessionStarted } from './slices/authSlice';
import { addToCart, applyCoupon, updateQuantity } from './slices/cartSlice';
import { setFilters, setPage, toggleBrand } from './slices/filterSlice';
import { placeOrder } from './slices/orderSlice';
import { toggleWishlist } from './slices/wishlistSlice';
import { computePriceSummary, selectPriceSummary } from './selectors/cartSelector';
import { buildMockOrder } from '@/services/mockOrders';
import { productsApi, toProductQueryParams, PAGE_SIZE } from '@/api/productsApi';
import { initialFilters } from './slices/filterSlice';
import { COUPONS, MAX_QTY_PER_ITEM, PRICE_SLIDER } from '@/constants/catalog';
import type { Product, User } from '@/types';

const product = (overrides: Partial<Product> = {}): Product => ({
  id: 'p1',
  slug: 'roadster-shirt-abc123',
  title: 'Slim Fit Shirt',
  brand: 'Roadster',
  description: '',
  category: 'Men',
  images: ['https://example.com/a.jpg'],
  price: 999,
  originalPrice: 1999,
  discountPercentage: 50,
  sizes: ['M', 'L'],
  stock: 10,
  rating: 4.2,
  ratingsCount: 10,
  ...overrides,
});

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

describe('cart', () => {
  it('adding the same product+size increments quantity, capped at the max', () => {
    for (let i = 0; i < MAX_QTY_PER_ITEM + 3; i++)
      store.dispatch(addToCart({ product: product(), size: 'M' }));
    const items = store.getState().cart.cartItems;
    expect(items).toHaveLength(1);
    expect(items[0].quantity).toBe(MAX_QTY_PER_ITEM);
  });

  it('different sizes are separate lines; quantity 0 removes a line', () => {
    store.dispatch(addToCart({ product: product(), size: 'M' }));
    store.dispatch(addToCart({ product: product(), size: 'L' }));
    expect(store.getState().cart.cartItems).toHaveLength(2);
    store.dispatch(updateQuantity({ id: store.getState().cart.cartItems[0].id, quantity: 0 }));
    expect(store.getState().cart.cartItems).toHaveLength(1);
  });

  it('invalid coupon codes are rejected', () => {
    store.dispatch(applyCoupon('NOPE'));
    expect(store.getState().cart.appliedCouponCode).toBeNull();
  });
});

describe('price summary & coupons', () => {
  const line = (price: number, originalPrice: number) => ({
    id: 'x',
    productId: 'p',
    size: 'M',
    quantity: 1,
    product: product({ price, originalPrice }),
  });
  const flat = COUPONS.find(c => c.type === 'flat')!;
  const pct = COUPONS.find(c => c.type === 'percent')!;

  it('charges delivery below the free-delivery threshold', () => {
    const s = computePriceSummary([line(500, 1000)], null);
    expect(s.deliveryFee).toBeGreaterThan(0);
    expect(s.totalAmount).toBe(500 + s.deliveryFee);
  });

  it('applies a flat coupon only above its minimum order value', () => {
    expect(computePriceSummary([line(flat.minOrderValue - 1, 5000)], flat).couponDiscount).toBe(0);
    expect(computePriceSummary([line(flat.minOrderValue, 5000)], flat).couponDiscount).toBe(flat.value);
  });

  it('caps a percent coupon at maxDiscount', () => {
    expect(computePriceSummary([line(100000, 200000)], pct).couponDiscount).toBe(pct.maxDiscount);
  });

  it('selector reflects the applied coupon (case-insensitive code)', () => {
    store.dispatch(
      addToCart({
        product: product({ price: flat.minOrderValue, originalPrice: flat.minOrderValue * 2 }),
        size: 'M',
      }),
    );
    store.dispatch(applyCoupon(flat.code.toLowerCase()));
    expect(selectPriceSummary(store.getState()).couponDiscount).toBe(flat.value);
  });
});

describe('session lifecycle', () => {
  it('sessionStarted stores the user + in-memory token; sessionEnded clears all user data', () => {
    store.dispatch(sessionStarted({ user, accessToken: 'tok' }));
    store.dispatch(addToCart({ product: product(), size: 'M' }));
    store.dispatch(toggleWishlist(product()));
    expect(store.getState().auth).toMatchObject({ status: 'authenticated', accessToken: 'tok' });

    store.dispatch(sessionEnded());
    const s = store.getState();
    expect(s.auth).toMatchObject({ user: null, accessToken: null, status: 'anonymous' });
    expect(s.cart.cartItems).toEqual([]);
    expect(s.wishlist.items).toEqual([]);
  });

  it('placing an order records it and empties the cart', () => {
    store.dispatch(sessionStarted({ user, accessToken: 'tok' }));
    store.dispatch(addToCart({ product: product(), size: 'M' }));
    const state = store.getState();
    const order = buildMockOrder({
      userId: user.id,
      items: state.cart.cartItems,
      address: user.addresses[0],
      paymentMethod: 'COD',
      summary: selectPriceSummary(state),
    });
    store.dispatch(placeOrder(order));
    expect(store.getState().cart.cartItems).toEqual([]);
    expect(store.getState().order.lastPlacedOrderId).toBe(order.id);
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
      [1, 2, 3].map(page => store.dispatch(productsApi.endpoints.getMyProducts.initiate(page))),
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
    const result = await store.dispatch(productsApi.endpoints.getMyProducts.initiate(1));
    expect(result.isError).toBe(true);
    expect(store.getState().auth.status).toBe('anonymous');
  });
});
