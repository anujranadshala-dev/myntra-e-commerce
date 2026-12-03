import { expect, test } from '@playwright/test';
import { login } from './helpers';

// Regression: after logout the navbar kept showing the previous user's bag and wishlist counts, because
// RTK Query hooks return their last result when a query switches to `skip`.
test('logout clears the bag and wishlist badges; logging back in restores them', async ({ page }) => {
  const user = { email: `e2e-session-${Date.now()}@test.dev`, password: 'password123', firstName: 'Badge' };

  // A fresh account with one item in the bag and one in the wishlist (set up through the API).
  const reg = await page.request.post('/api/v1/auth/register', {
    data: { name: 'Badge Tester', email: user.email, password: user.password },
  });
  const headers = { Authorization: `Bearer ${(await reg.json()).data.accessToken}` };
  const product = (await (await page.request.get('/api/v1/products?limit=1')).json()).data[0];
  await page.request.post('/api/v1/cart/items', {
    headers,
    data: { productId: product.id, size: product.sizes[0] },
  });
  await page.request.put(`/api/v1/wishlist/${product.id}`, { headers });

  const bag = page.getByRole('button', { name: /^Shopping bag/ });
  const wishlist = page.getByRole('button', { name: /^Wishlist,/ });

  // Registering through page.request set the refresh cookie, so the app resumes that session on load.
  await page.goto('/');
  await expect(page.getByRole('button', { name: user.firstName })).toBeVisible();
  await expect(bag).toHaveAccessibleName('Shopping bag, 1 items');
  await expect(wishlist).toHaveAccessibleName('Wishlist, 1 items');

  await page.getByRole('button', { name: user.firstName }).click();
  await page.getByRole('menuitem', { name: 'Logout' }).click();
  await expect(page.getByRole('button', { name: 'Profile' })).toBeVisible();
  await expect(bag).toHaveAccessibleName('Shopping bag, 0 items');
  await expect(wishlist).toHaveAccessibleName('Wishlist, 0 items');

  await login(page, user);
  await expect(bag).toHaveAccessibleName('Shopping bag, 1 items');
  await expect(wishlist).toHaveAccessibleName('Wishlist, 1 items');
});
