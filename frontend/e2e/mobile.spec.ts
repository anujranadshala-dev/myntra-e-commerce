import { expect, test } from '@playwright/test';

test('mobile: no horizontal scroll, catalogue and assistant usable', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('section[aria-label="Products"] article').first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'page scrolls horizontally').toBeLessThanOrEqual(0);
  await expect(page.getByRole('button', { name: 'Ask Myra' })).toBeVisible();
});
