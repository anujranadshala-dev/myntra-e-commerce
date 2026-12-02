import { expect, test } from '@playwright/test';
import { openFirstProduct, search } from './helpers';

test.describe('guest browsing', () => {
  test('home shows the catalogue with server-side pagination', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /All Products/ })).toContainText('items');
    await expect(page.locator('section[aria-label="Products"] article')).toHaveCount(24);
    await page.getByRole('navigation', { name: 'Pagination' }).getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText(/Page 2 of/)).toBeVisible();
  });

  test('search, filter and suggestions', async ({ page }) => {
    await page.goto('/');
    // Suggestions come from the API as you type.
    await page.getByRole('searchbox', { name: 'Search products' }).fill('ro');
    await expect(page.getByRole('button', { name: 'Roadster' })).toBeVisible();

    await search(page, 'shirt');
    const count = page.locator('section[aria-label="Products"] article');
    await expect(count.first()).toBeVisible();

    await page.getByRole('radio', { name: 'Men', exact: true }).check();
    await expect(page.getByRole('heading', { name: /^Men/ })).toBeVisible();
    await expect(page.getByText('Category: Men')).toBeVisible(); // active filter chip
    await page.getByRole('button', { name: 'Clear All' }).first().click();
    await expect(page.getByText('Category: Men')).toBeHidden();
  });

  test('product page is a real, shareable URL (deep link + back button)', async ({ page }) => {
    await page.goto('/');
    const title = await openFirstProduct(page, 'shirt');
    const url = page.url();
    await expect(page.getByRole('dialog')).toContainText(title);

    await page.goto(url); // fresh load straight onto the product page
    await expect(page.getByRole('dialog')).toContainText(title);

    await page.goBack();
    await expect(page).toHaveURL(/localhost:3055\/(\?.*)?$/);
  });

  test('guests are asked to log in before adding to bag', async ({ page }) => {
    await page.goto('/');
    await openFirstProduct(page, 'shirt');
    const pdp = page.getByRole('dialog');
    await pdp.getByRole('radiogroup', { name: 'Select Size' }).getByRole('radio').first().click();
    await pdp.getByRole('button', { name: 'Add to Bag' }).click();
    await expect(page.getByRole('dialog', { name: 'Login' })).toBeVisible();
  });

  test('unknown routes show a 404 page', async ({ page }) => {
    await page.goto('/definitely-not-a-page');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });
});
