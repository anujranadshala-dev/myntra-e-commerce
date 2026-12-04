import type { User } from '@/types';
import { baseApi, unwrap, type AuthPayload } from './baseApi';

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  role: 'user' | 'seller';
}

export const authApi = baseApi.injectEndpoints({
  endpoints: build => ({
    login: build.mutation<AuthPayload, { email: string; password: string }>({
      query: body => ({ url: '/auth/login', method: 'POST', body }),
      transformResponse: unwrap<AuthPayload>,
    }),
    register: build.mutation<AuthPayload, RegisterRequest>({
      query: body => ({ url: '/auth/register', method: 'POST', body }),
      transformResponse: unwrap<AuthPayload>,
    }),
    /** "Continue with Google": sends Google's ID token; the API verifies it and starts a normal session. */
    googleLogin: build.mutation<
      AuthPayload & { linked?: boolean; created?: boolean },
      { credential: string }
    >({
      query: body => ({ url: '/auth/google', method: 'POST', body }),
      transformResponse: unwrap<AuthPayload & { linked?: boolean; created?: boolean }>,
    }),
    /** Public sign-in options. googleClientId null = Google sign-in is off (button hidden). */
    authConfig: build.query<{ googleClientId: string | null }, void>({
      query: () => '/auth/config',
      transformResponse: unwrap<{ googleClientId: string | null }>,
    }),
    /** Called once on app start: turns the httpOnly cookie back into a session (survives page reloads). */
    refreshSession: build.mutation<AuthPayload, void>({
      query: () => ({ url: '/auth/refresh', method: 'POST' }),
      transformResponse: unwrap<AuthPayload>,
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),
    me: build.query<User, void>({
      query: () => '/auth/me',
      transformResponse: unwrap<User>,
      providesTags: ['Me'],
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useGoogleLoginMutation,
  useAuthConfigQuery,
} = authApi;
