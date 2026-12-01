import { useEffect } from 'react';
import { authApi } from '@/api/authApi';
import type { AppDispatch } from '@/store/store';
import { useAppDispatch } from '@/store/hooks';
import { sessionEnded, sessionStarted } from '@/store/slices/authSlice';

/**
 * Module-level guard: the refresh must run exactly once per page load.
 * React StrictMode mounts effects twice in development. Two concurrent refreshes with the same
 * cookie would look like token reuse to the server (it rotates the token on every use).
 */
let restoreStarted = false;

async function restore(dispatch: AppDispatch) {
  try {
    const session = await dispatch(authApi.endpoints.refreshSession.initiate()).unwrap();
    dispatch(sessionStarted(session));
  } catch {
    dispatch(sessionEnded());
  }
}

/**
 * On first load, exchange the httpOnly refresh cookie for a new access token.
 * This keeps users logged in across page reloads without storing any token in JS-readable storage.
 */
export function useSessionRestore() {
  const dispatch = useAppDispatch();
  useEffect(() => {
    if (restoreStarted) return;
    restoreStarted = true;
    void restore(dispatch);
  }, [dispatch]);
}
