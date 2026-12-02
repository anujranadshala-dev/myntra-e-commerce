import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { login, openFirstProduct } from './helpers';

/**
 * Automated accessibility checks (axe-core, WCAG 2.1 A/AA rules). Automation catches roughly a third of
 * real issues. It doesn't replace keyboard and screen-reader testing, but it stops regressions in CI.
 * Fails on "serious" and "critical" findings.
 */
async function audit(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const blocking = results.violations.filter(v => v.impact === 'serious' || v.impact === 'critical');
  const report = blocking.map(
    v => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length}×) e.g. ${v.nodes[0]?.target.join(' ')}`,
  );
  expect(report, report.join('\n')).toEqual([]);
}

test('home page', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('section[aria-label="Products"] article').first()).toBeVisible();
  await audit(page);
});

test('product page', async ({ page }) => {
  await page.goto('/');
  await openFirstProduct(page, 'shirt');
  await audit(page);
});

test('checkout', async ({ page }) => {
  await login(page);
  await page.goto('/checkout');
  await expect(page.getByRole('dialog')).toBeVisible();
  await audit(page);
});
