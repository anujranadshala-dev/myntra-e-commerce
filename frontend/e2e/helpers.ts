import { expect, type Page } from '@playwright/test';

export const SHOPPER = { email: 'john@example.com', password: 'password123', firstName: 'John' };
export const SELLER = { email: 'seller@example.com', password: 'seller1234', firstName: 'Style' };
/** The local/E2E seed's admin. On a remote database the seed generates a random password instead. */
export const ADMIN = { email: 'john@admin.com', password: 'admin1234', firstName: 'Admin' };

/** Logs in through the real UI (the auth modal), the way a user would. */
export async function login(page: Page, user = SHOPPER) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Profile' }).click();
  const dialog = page.getByRole('dialog', { name: 'Login' });
  await dialog.getByLabel('Email address').fill(user.email);
  await dialog.getByLabel('Password').fill(user.password);
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: user.firstName })).toBeVisible();
}

/** Opens the product page of the first in-stock search result and returns its title. */
export async function openFirstProduct(page: Page, query: string) {
  await search(page, query);
  const firstCard = page.locator('section[aria-label="Products"] article').first();
  const title = (await firstCard.locator('h3 + p').textContent())?.trim() ?? '';
  await firstCard.locator('a[href^="/product/"]').first().click();
  await expect(page).toHaveURL(/\/product\//);
  await expect(page.getByRole('dialog')).toBeVisible();
  return title;
}

export async function search(page: Page, query: string) {
  const box = page.getByRole('searchbox', { name: 'Search products' });
  await box.fill(query);
  await box.press('Enter');
  await expect(page.getByText(`Showing results for "${query}"`)).toBeVisible();
}

/** Adds the currently open product to the bag (first size) and opens the bag drawer. */
export async function addOpenProductToBag(page: Page) {
  const pdp = page.getByRole('dialog');
  await pdp.getByRole('radiogroup', { name: 'Select Size' }).getByRole('radio').first().click();
  await pdp.getByRole('button', { name: 'Add to Bag' }).click();
  await pdp.getByRole('button', { name: /Go to Bag/ }).click();
  await expect(page.getByRole('dialog', { name: 'Shopping bag' })).toBeVisible();
}
