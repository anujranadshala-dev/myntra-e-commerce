import { useCallback } from 'react';
import { Product } from '@/types';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setIsAuthOpen } from '@/store/slices/authSlice';
import { addToCart } from '@/store/slices/cartSlice';
import { toggleWishlist } from '@/store/slices/wishlistSlice';

/**
 * Cart and wishlist actions with the login check built in.
 * Each returns `true` if the action ran, or `false` if the login modal was opened instead.
 */
export function useShopActions() {
  const dispatch = useAppDispatch();
  const userId = useAppSelector(state => state.auth.user?.id);

  const ensureAuth = useCallback(() => {
    if (userId) return true;
    dispatch(setIsAuthOpen(true));
    return false;
  }, [userId, dispatch]);

  const addItemToCart = useCallback(
    (product: Product, size: string) => {
      if (!ensureAuth()) return false;
      dispatch(addToCart({ product, size, userId }));
      return true;
    },
    [ensureAuth, dispatch, userId],
  );

  const toggleWishlistItem = useCallback(
    (product: Product) => {
      if (!ensureAuth()) return false;
      dispatch(toggleWishlist(product));
      return true;
    },
    [ensureAuth, dispatch],
  );

  return { addItemToCart, toggleWishlistItem };
}

export const useIsWishlisted = (productId: string) =>
  useAppSelector(state => state.wishlist.items.some(p => p.id === productId));
