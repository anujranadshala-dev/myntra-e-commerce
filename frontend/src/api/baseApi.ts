import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';
import type { User } from '@/types';
import { sessionEnded, sessionStarted } from '@/store/slices/authSlice';

/** Same shape as the backend error envelope. Components switch on `code`, never on the message text. */
export interface ApiErrorBody {
  code: string;
  message: string;
  details?: { path: string; message: string }[];
  requestId?: string;
}

export interface AuthPayload {
  user: User;
  accessToken: string;
  accessTokenExpiresIn: number;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  // Sends the httpOnly refresh cookie. The access token lives only in memory (Redux), never in localStorage.
  credentials: 'include',
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as { auth: { accessToken: string | null } }).auth.accessToken;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return headers;
  },
});

/**
 * One in-flight refresh shared by every request that hits a 401 at the same time.
 * Without this, five parallel requests would fire five refreshes, and since the server rotates
 * the token on each use, four of them would look like token reuse.
 */
let refreshInFlight: Promise<boolean> | null = null;

const AUTH_ENDPOINTS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

export const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions,
) => {
  let result = await rawBaseQuery(args, api, extraOptions);

  const url = typeof args === 'string' ? args : args.url;
  if (result.error?.status !== 401 || AUTH_ENDPOINTS.some(p => url.startsWith(p))) return result;

  refreshInFlight ??= (async () => {
    const refresh = await rawBaseQuery({ url: '/auth/refresh', method: 'POST' }, api, extraOptions);
    const data = (refresh.data as { data?: AuthPayload } | undefined)?.data;
    if (data) {
      api.dispatch(sessionStarted(data));
      return true;
    }
    api.dispatch(sessionEnded());
    return false;
  })().finally(() => {
    refreshInFlight = null;
  });

  if (await refreshInFlight) result = await rawBaseQuery(args, api, extraOptions);
  return result;
};

/** Unwraps `{ success, data }` so endpoints return the payload directly. */
export const unwrap = <T>(response: { data: T }) => response.data;

export function getApiError(error: unknown): ApiErrorBody {
  const body = (error as { data?: { error?: ApiErrorBody } } | undefined)?.data?.error;
  if (body) return body;
  const status = (error as FetchBaseQueryError | undefined)?.status;
  if (status === 'FETCH_ERROR')
    return { code: 'NETWORK_ERROR', message: 'Cannot reach the server. Is the API running?' };
  return { code: 'UNKNOWN', message: 'Something went wrong. Please try again.' };
}

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['Product', 'ProductList', 'Me', 'Cart', 'Wishlist', 'Addresses', 'Orders', 'AdminUsers'],
  endpoints: () => ({}),
});
