import { useCallback } from 'react';
import { Product } from '@/types';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setIsAuthOpen } from '@/store/slices/authSlice';
import {
  useAddToCartMutation,
  useGetCartQuery,
  useGetWishlistQuery,
  useSetWishlistedMutation,
} from '@/api/shopApi';
import { getApiError } from '@/api/baseApi';

const useIsAuthenticated = () => useAppSelector(state => state.auth.status === 'authenticated');

/*
 * Signed out = no data, enforced here. When a query switches to `skip`, RTK Query's hook keeps returning
 * its LAST result, even after logout wiped the cache (resetApiState). Without this guard the previous
 * user's bag and wishlist counts stay on screen after logout.
 */

/** The current user's cart. The query is skipped (no request) while logged out. */
export function useCart() {
  const authed = useIsAuthenticated();
  const result = useGetCartQuery(undefined, { skip: !authed });
  return authed ? result : { ...result, data: undefined };
}

/** The current user's wishlist. The query is skipped while logged out. */
export function useWishlist() {
  const authed = useIsAuthenticated();
  const result = useGetWishlistQuery(undefined, { skip: !authed });
  return authed ? result : { ...result, data: undefined };
}

export function useIsWishlisted(productId: string) {
  const authed = useIsAuthenticated();
  const { isWishlisted } = useGetWishlistQuery(undefined, {
    skip: !authed,
    // Re-renders only when THIS product's status changes, not on every wishlist update.
    selectFromResult: ({ data }) => ({ isWishlisted: !!data?.productIds.includes(productId) }),
  });
  return authed && isWishlisted;
}

export type ActionResult = { ok: true } | { ok: false; message?: string; needsLogin?: boolean };

/** Cart and wishlist actions with the login gate built in. */
export function useShopActions() {
  const dispatch = useAppDispatch();
  const authed = useIsAuthenticated();
  const [addToCart] = useAddToCartMutation();
  const [setWishlisted] = useSetWishlistedMutation();
  const { data: wishlist } = useWishlist();

  const ensureAuth = useCallback(() => {
    if (authed) return true;
    dispatch(setIsAuthOpen(true));
    return false;
  }, [authed, dispatch]);

  const addItemToCart = useCallback(
    async (product: Pick<Product, 'id'>, size: string): Promise<ActionResult> => {
      if (!ensureAuth()) return { ok: false, needsLogin: true };
      try {
        await addToCart({ productId: product.id, size }).unwrap();
        return { ok: true };
      } catch (err) {
        return { ok: false, message: getApiError(err).message };
      }
    },
    [ensureAuth, addToCart],
  );

  const toggleWishlistItem = useCallback(
    (product: Pick<Product, 'id'>) => {
      if (!ensureAuth()) return;
      const wishlisted = !wishlist?.productIds.includes(product.id);
      void setWishlisted({ productId: product.id, wishlisted });
    },
    [ensureAuth, setWishlisted, wishlist],
  );

  return { addItemToCart, toggleWishlistItem };
}
