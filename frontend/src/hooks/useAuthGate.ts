import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setIsAuthOpen } from '@/store/slices/authSlice';

/**
 * Returns `requireAuth(action)`. It runs the action if the user is signed in,
 * and otherwise opens the login modal. This replaces the copy-pasted `if (!user)` checks.
 */
export function useAuthGate() {
  const user = useAppSelector(state => state.auth.user);
  const dispatch = useAppDispatch();

  const requireAuth = useCallback(
    (action: () => void) => {
      if (user) action();
      else dispatch(setIsAuthOpen(true));
    },
    [user, dispatch],
  );

  return { user, requireAuth };
}
