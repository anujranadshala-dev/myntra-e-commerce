import React, { useEffect, useRef } from 'react';
import { Navigate } from 'react-router';
import { Loader2 } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { isSellerRole, setIsAuthOpen } from '@/store/slices/authSlice';

interface RequireAuthProps {
  children: React.ReactNode;
  /** Only sellers/admins may access. */
  sellerOnly?: boolean;
}

/**
 * Route guard. It only improves UX: the API enforces authorization (JWT + role middleware),
 * because anything on the client can be bypassed.
 */
export const RequireAuth: React.FC<RequireAuthProps> = ({ children, sellerOnly = false }) => {
  const { user, status } = useAppSelector(state => state.auth);
  const dispatch = useAppDispatch();
  const previous = useRef(status);

  useEffect(() => {
    // Offer the login modal only to visitors who ARRIVE signed out (deep link, reload).
    // If the session ends while on this page (logout, account deletion), just go home quietly.
    // Redux re-renders synchronously while navigation lands a tick later, so this can't rely on call order.
    if (status === 'anonymous' && previous.current !== 'authenticated') dispatch(setIsAuthOpen(true));
    previous.current = status;
  }, [status, dispatch]);

  // While the session is being restored from the refresh cookie, wait instead of redirecting.
  if (status === 'restoring') {
    return (
      <div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
        <Loader2 className="w-8 h-8 animate-spin text-white" aria-label="Loading" />
      </div>
    );
  }
  if (!user) return <Navigate to="/" replace />;
  if (sellerOnly && !isSellerRole(user)) return <Navigate to="/" replace />;
  return <>{children}</>;
};
