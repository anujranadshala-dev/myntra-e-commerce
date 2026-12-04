import type { User } from '@/types';
import { sessionStarted, userUpdated } from '@/store/slices/authSlice';
import { baseApi, unwrap, type AuthPayload } from './baseApi';

/** Every profile mutation returns the updated user, which is pushed into the auth state (navbar name, photo). */
async function syncUser(
  _arg: unknown,
  {
    dispatch,
    queryFulfilled,
  }: { dispatch: (a: unknown) => unknown; queryFulfilled: Promise<{ data: User }> },
) {
  try {
    dispatch(userUpdated((await queryFulfilled).data));
  } catch {
    /* the component shows the error */
  }
}

export const profileApi = baseApi.injectEndpoints({
  endpoints: build => ({
    updateProfile: build.mutation<User, { name?: string; mobile?: string | null }>({
      query: body => ({ url: '/users/me', method: 'PATCH', body }),
      transformResponse: unwrap<User>,
      onQueryStarted: syncUser,
    }),
    uploadAvatar: build.mutation<User, string>({
      query: image => ({ url: '/users/me/avatar', method: 'PUT', body: { image } }),
      transformResponse: unwrap<User>,
      onQueryStarted: syncUser,
    }),
    removeAvatar: build.mutation<User, void>({
      query: () => ({ url: '/users/me/avatar', method: 'DELETE' }),
      transformResponse: unwrap<User>,
      onQueryStarted: syncUser,
    }),
    changePassword: build.mutation<AuthPayload, { currentPassword?: string; newPassword: string }>({
      query: body => ({ url: '/auth/change-password', method: 'POST', body }),
      transformResponse: unwrap<AuthPayload>,
      // New tokens: other devices were signed out, this one continues with a fresh session.
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          dispatch(sessionStarted((await queryFulfilled).data));
        } catch {
          /* shown by the form */
        }
      },
    }),
    deleteAccount: build.mutation<void, { password?: string; confirm: 'DELETE' }>({
      query: body => ({ url: '/auth/account', method: 'DELETE', body }),
      // The caller navigates away from /profile first, then ends the session (see AccountTab).
    }),
  }),
});

export const {
  useUpdateProfileMutation,
  useUploadAvatarMutation,
  useRemoveAvatarMutation,
  useChangePasswordMutation,
  useDeleteAccountMutation,
} = profileApi;
