import { expect, test } from '@playwright/test';
import { login, SELLER } from './helpers';

test('seller dashboard: analytics charts (lazy-loaded) and own products', async ({ page }) => {
  await login(page, SELLER);
  await page.getByRole('button', { name: SELLER.firstName }).click();
  await page.getByRole('menuitem', { name: 'Admin Dashboard' }).click();
  await expect(page).toHaveURL(/\/admin$/);

  const dash = page.getByRole('dialog', { name: 'Admin dashboard' });
  await expect(dash.getByRole('heading', { name: 'My sales' })).toBeVisible();
  await expect(dash.getByText('GMV per day')).toBeVisible();
  await expect(dash.locator('.recharts-line-curve')).toBeVisible(); // the chart rendered
  await dash.getByRole('radio', { name: 'Last 7 days' }).click();
  await expect(dash.getByRole('radio', { name: 'Last 7 days' })).toHaveAttribute('aria-checked', 'true');

  await dash.getByRole('button', { name: /Products & Inventory/ }).click();
  await expect(dash.getByRole('button', { name: /^Edit / }).first()).toBeVisible();
});

test('shoppers cannot open the dashboard (route guard; the API also returns 403)', async ({ page }) => {
  await login(page);
  await page.goto('/admin');
  await expect(page).toHaveURL(/localhost:3055\/$/);
  await expect(page.getByRole('dialog', { name: 'Admin dashboard' })).toHaveCount(0);
});

test('assistant launcher opens the chat (disabled in E2E: no API key)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Ask Myra' }).click();
  const panel = page.getByRole('dialog', { name: 'Shopping assistant' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText(/configured/)).toBeVisible();
});

test('visiting a protected page while signed out offers the login modal', async ({ page }) => {
  await page.goto('/orders');
  await expect(page.getByRole('dialog', { name: 'Login' })).toBeVisible();
  await expect(page).toHaveURL(/localhost:3055\/$/);
});
