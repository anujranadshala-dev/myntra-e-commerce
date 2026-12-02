import { expect, test } from '@playwright/test';
import { addOpenProductToBag, login, openFirstProduct } from './helpers';

test.describe('checkout', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('Cash on Delivery: bag → checkout → order placed → cancel releases it', async ({ page }) => {
    await openFirstProduct(page, 'shirt');
    await addOpenProductToBag(page);

    const bag = page.getByRole('dialog', { name: 'Shopping bag' });
    await expect(bag.getByText(/Total Amount/).first()).toBeVisible();
    await bag.getByRole('button', { name: 'Place Order' }).click();

    const checkout = page.getByRole('dialog', { name: 'Secure checkout' });
    await expect(checkout).toBeVisible();
    await expect(checkout.getByText('Bengaluru', { exact: false }).first()).toBeVisible(); // seeded saved address
    await checkout.getByText('Cash On Delivery').click();
    await checkout.getByRole('button', { name: 'Place Order' }).click();

    await expect(page).toHaveURL(/\/orders$/);
    const orders = page.getByRole('dialog', { name: 'My orders' });
    await expect(orders.getByText(/placed successfully/)).toBeVisible();

    // Cancel the newest order (needs confirmation)
    page.once('dialog', d => d.accept());
    await orders.getByRole('button', { name: 'Cancel' }).first().click();
    await expect(orders.getByText(/was cancelled/)).toBeVisible();
  });

  test('online payment via the gateway (mock in E2E): pay → verified → paid order', async ({ page }) => {
    await openFirstProduct(page, 'jeans');
    await addOpenProductToBag(page);
    await page
      .getByRole('dialog', { name: 'Shopping bag' })
      .getByRole('button', { name: 'Place Order' })
      .click();

    const checkout = page.getByRole('dialog', { name: 'Secure checkout' });
    await checkout.getByText('Pay Online (Razorpay)').click();
    await checkout.getByRole('button', { name: /^Pay ₹/ }).click();

    // The server issued a gateway order. The (mock) gateway returns a signed payment the API verifies.
    const gateway = page.getByRole('dialog', { name: 'Test payment gateway' });
    await expect(gateway).toBeVisible();
    await gateway.getByRole('button', { name: 'Pay now' }).click();

    await expect(page).toHaveURL(/\/orders$/);
    const orders = page.getByRole('dialog', { name: 'My orders' });
    await expect(orders.getByText(/placed successfully/)).toBeVisible();
    await expect(orders.getByText('Status: Paid').first()).toBeVisible();
  });

  test('a declined payment keeps the items reserved and lets the shopper retry', async ({ page }) => {
    await openFirstProduct(page, 'shoes');
    await addOpenProductToBag(page);
    await page
      .getByRole('dialog', { name: 'Shopping bag' })
      .getByRole('button', { name: 'Place Order' })
      .click();

    const checkout = page.getByRole('dialog', { name: 'Secure checkout' });
    await checkout.getByText('Pay Online (Razorpay)').click();
    await checkout.getByRole('button', { name: /^Pay ₹/ }).click();
    await page
      .getByRole('dialog', { name: 'Test payment gateway' })
      .getByRole('button', { name: 'Simulate failure' })
      .click();

    await expect(checkout.getByRole('alert')).toContainText(/declined/i);
    await expect(checkout.getByRole('button', { name: /^Pay ₹/ })).toBeEnabled(); // can retry
  });
});
