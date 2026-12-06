import { expect, test } from '@playwright/test';
import { ADMIN, login, SELLER, SHOPPER } from './helpers';

test('seller dashboard: overview, own analytics, own products (edit stock), own orders', async ({ page }) => {
  await login(page, SELLER);
  await page.getByRole('button', { name: SELLER.firstName }).click();
  await page.getByRole('menuitem', { name: 'Seller Dashboard' }).click();
  await expect(page).toHaveURL(/\/admin$/);

  const dash = page.getByRole('dialog', { name: 'Seller dashboard' });
  const nav = dash.getByRole('navigation', { name: 'Dashboard sections' });

  // Overview: own numbers
  await expect(dash.getByRole('heading', { name: `Hi ${SELLER.firstName}` })).toBeVisible();
  await expect(dash.getByText('Your sales')).toBeVisible();

  // Analytics (charts are lazy-loaded): seller scope only, no store toggle
  await nav.getByRole('button', { name: 'Analytics' }).click();
  await expect(dash.getByRole('heading', { name: 'My sales' })).toBeVisible();
  await expect(dash.locator('.recharts-line-curve')).toBeVisible();
  await expect(dash.getByRole('radiogroup', { name: 'Analytics scope' })).toHaveCount(0);
  await dash.getByRole('radio', { name: 'Last 7 days' }).click();
  await expect(dash.getByRole('radio', { name: 'Last 7 days' })).toHaveAttribute('aria-checked', 'true');

  // Products: only their own, no "all sellers" switch; edit stock and sizes
  await nav.getByRole('button', { name: 'Products' }).click();
  await expect(dash.getByRole('heading', { name: 'My products' })).toBeVisible();
  await expect(dash.getByRole('radiogroup', { name: 'Whose products' })).toHaveCount(0);
  const firstRow = dash.getByRole('row').nth(1);
  await firstRow.getByRole('button', { name: /^Edit / }).click();
  const form = page.getByRole('dialog', { name: 'Edit product' });
  await form.getByLabel('Stock (units)').fill('3');
  await form.getByRole('button', { name: 'Clothing' }).click();
  await expect(form.getByLabel('Sizes (comma-separated)')).toHaveValue('XS, S, M, L, XL, XXL');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form).toBeHidden();
  await expect(dash.getByText('Low · 3 left').first()).toBeVisible();

  // Orders: read-only list of orders with their items
  await nav.getByRole('button', { name: 'Orders' }).click();
  await expect(dash.getByRole('heading', { name: 'My orders' })).toBeVisible();
  await expect(dash.getByText('Your sale').first()).toBeVisible();
  await expect(dash.getByRole('combobox', { name: /Update status of order/ })).toHaveCount(0);
});

test('admin dashboard: store-wide view, all products, and order status changes', async ({ page }) => {
  await login(page, ADMIN);
  await page.getByRole('button', { name: ADMIN.firstName }).click();
  await page.getByRole('menuitem', { name: 'Admin Dashboard' }).click();

  const dash = page.getByRole('dialog', { name: 'Admin dashboard' });
  const nav = dash.getByRole('navigation', { name: 'Dashboard sections' });
  await expect(dash.getByText('Store sales')).toBeVisible();

  await nav.getByRole('button', { name: 'Analytics' }).click();
  await expect(dash.getByRole('heading', { name: 'Store performance' })).toBeVisible();
  await dash.getByRole('radio', { name: 'My products' }).click();
  await expect(dash.getByRole('heading', { name: 'My sales' })).toBeVisible();

  await nav.getByRole('button', { name: 'Products' }).click();
  await expect(dash.getByRole('heading', { name: 'All products' })).toBeVisible();
  await dash.getByRole('radio', { name: 'Mine' }).click();
  await expect(dash.getByRole('heading', { name: 'My products' })).toBeVisible();

  // Orders: move a newly placed order to "Processing"
  await nav.getByRole('button', { name: 'Orders' }).click();
  await expect(dash.getByRole('heading', { name: 'All orders' })).toBeVisible();
  await dash.getByLabel('Filter by status').selectOption('PLACED');
  const status = dash.getByRole('combobox', { name: /Update status of order/ }).first();
  const label = (await status.getAttribute('aria-label'))!;
  const orderNumber = label.replace('Update status of order ', '');
  await status.selectOption('PROCESSING');
  await dash.getByLabel('Filter by status').selectOption('PROCESSING');
  await expect(dash.getByText(orderNumber)).toBeVisible();
});

test('admin: order details and the refunds queue', async ({ page }) => {
  await login(page, ADMIN);
  await page.goto('/admin');
  const dash = page.getByRole('dialog', { name: 'Admin dashboard' });

  // Overview card → Orders, straight on the refunds queue
  await dash.getByRole('button', { name: /refunds? due/ }).click();
  await expect(dash.getByRole('heading', { name: 'Refunds due' })).toBeVisible();
  const first = dash.getByRole('button', { name: /^View details of order / }).first();
  const orderNumber = (await first.getAttribute('aria-label'))!.replace('View details of order ', '');
  await first.click();

  const detail = page.getByRole('dialog', { name: 'Order details' });
  await expect(detail.getByText('Buyer')).toBeVisible();
  await expect(detail.getByText('Timeline')).toBeVisible();
  await detail.getByLabel('Refund reference (optional)').fill('rfnd_e2e_1');
  await detail.getByRole('button', { name: 'Mark refunded' }).click();
  await expect(detail.getByText('rfnd_e2e_1')).toBeVisible();
  await expect(detail.getByText(/Refund due/)).toHaveCount(0);
  await detail.getByRole('button', { name: 'Close order details' }).click();

  // It left the queue; searching all orders still finds it
  await expect(dash.getByText(orderNumber)).toHaveCount(0);
  await dash.getByRole('radio', { name: 'All orders' }).click();
  await dash.getByLabel('Search orders').fill(orderNumber.toLowerCase());
  await expect(dash.getByRole('button', { name: `View details of order ${orderNumber}` })).toBeVisible();
});

test('admin: users — filter sellers, block and unblock a shopper', async ({ page }) => {
  await login(page, ADMIN);
  await page.goto('/admin');
  const dash = page.getByRole('dialog', { name: 'Admin dashboard' });
  await dash
    .getByRole('navigation', { name: 'Dashboard sections' })
    .getByRole('button', { name: 'Users' })
    .click();

  await dash.getByRole('radio', { name: 'Sellers' }).click();
  await expect(dash.getByText(SELLER.email)).toBeVisible();

  await dash.getByRole('radio', { name: 'All' }).click();
  // The search waits for typing to pause, so open the row that actually shows this email.
  const openRow = async (email: string) => {
    await dash.getByLabel('Search users').fill(email);
    await dash
      .getByRole('row')
      .filter({ hasText: email })
      .getByRole('button', { name: /^Open account / })
      .click();
  };
  await openRow(SHOPPER.email);
  const account = page.getByRole('dialog', { name: 'Account details' });
  await expect(account.getByText('Latest orders')).toBeVisible();

  page.once('dialog', d => d.accept());
  await account.getByRole('button', { name: 'Block' }).click();
  await expect(account.getByText('Blocked').first()).toBeVisible();
  // Unblock straight away: later tests sign in as this shopper.
  await account.getByRole('button', { name: 'Unblock' }).click();
  await expect(account.getByRole('button', { name: 'Block' })).toBeVisible();

  // An admin can't lock themselves out
  await account.getByRole('button', { name: 'Close account details' }).click();
  await openRow(ADMIN.email);
  await expect(account.getByText(/your own account/)).toBeVisible();
});

test('shoppers cannot open the dashboard (route guard; the API also returns 403)', async ({ page }) => {
  await login(page);
  await page.goto('/admin');
  await expect(page).toHaveURL(/localhost:3055\/$/);
  await expect(page.getByRole('dialog', { name: /dashboard/ })).toHaveCount(0);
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
