import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// 1×1 red PNG: real image bytes for the upload (resized to a 256px JPEG in the browser).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64',
);

test('profile: edit details, photo, address, password, then delete the account', async ({ page }) => {
  const email = `e2e-${Date.now()}@test.dev`;
  const password = 'password123';

  // Register through the UI
  await page.goto('/');
  await page.getByRole('button', { name: 'Profile' }).click();
  const auth = page.getByRole('dialog', { name: 'Login' });
  await auth.getByRole('tab', { name: 'Register' }).click();
  await page.getByLabel('Full name').fill('Riya Sharma');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create Account' }).click();
  await expect(page.getByRole('button', { name: 'Riya' })).toBeVisible();

  // Open the profile from the menu
  await page.getByRole('button', { name: 'Riya' }).click();
  await page.getByRole('menuitem', { name: 'My Profile' }).click();
  await expect(page).toHaveURL(/\/profile$/);
  const profile = page.getByRole('dialog', { name: 'My profile' });
  await expect(profile.getByLabel('Email')).toBeDisabled();

  // Accessibility of the new page
  const a11y = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    a11y.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => v.id),
  ).toEqual([]);

  // Name + mobile → the navbar updates immediately
  await profile.getByLabel('Full name').fill('Riya S Kapoor');
  await profile.getByLabel('Mobile number').fill('9876501234');
  await profile.getByRole('button', { name: 'Save changes' }).click();
  await expect(profile.getByText('Profile saved.')).toBeVisible();

  // Photo upload → shown in the profile header and the navbar
  await profile
    .locator('#avatar-input')
    .setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
  await expect(profile.getByText('Photo updated.')).toBeVisible();
  await expect(page.locator('header img[src*="/avatar?v="]')).toBeVisible();

  // Address
  await profile.getByRole('button', { name: 'Addresses' }).click();
  await profile.getByLabel('Full Name').fill('Riya Kapoor');
  await profile.getByLabel('10-digit Mobile Number').fill('9876501234');
  await profile.getByLabel('PIN Code').fill('560034');
  await profile.getByLabel('City').fill('Bengaluru');
  await profile.getByLabel('State').fill('Karnataka');
  await profile.getByPlaceholder(/Flat, House no/).fill('42, 5th Cross, Koramangala');
  await profile.getByRole('button', { name: 'Save address' }).click();
  await expect(profile.getByText('42, 5th Cross, Koramangala')).toBeVisible();

  // Password: wrong current password is rejected, the right one works
  await profile.getByRole('button', { name: 'Password' }).click();
  await profile.getByLabel('Current password', { exact: true }).fill('not-my-password');
  await profile.getByLabel('New password', { exact: true }).fill('newpassword456');
  await profile.getByLabel('Confirm new password', { exact: true }).fill('newpassword456');
  await profile.getByRole('button', { name: 'Update password' }).click();
  await expect(profile.getByRole('alert')).toContainText(/incorrect/i);
  await profile.getByLabel('Current password', { exact: true }).fill(password);
  await profile.getByRole('button', { name: 'Update password' }).click();
  await expect(profile.getByText(/Password changed/)).toBeVisible();

  // Delete the account (needs the NEW password + typing DELETE)
  await profile.getByRole('button', { name: 'Account' }).click();
  await profile.getByRole('button', { name: 'Delete my account' }).click();
  const del = profile.getByRole('button', { name: 'Permanently delete' });
  await profile.getByLabel('Your password', { exact: true }).fill('newpassword456');
  await expect(del).toBeDisabled();
  await profile.getByLabel(/Type DELETE/).fill('DELETE');
  await del.click();

  await expect(page).toHaveURL(/localhost:3055\/$/);
  await expect(page.getByRole('button', { name: 'Profile' })).toBeVisible(); // signed out

  // The account is really gone
  await page.getByRole('button', { name: 'Profile' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill('newpassword456');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('dialog', { name: 'Login' }).getByRole('alert')).toContainText(
    /Invalid email or password/,
  );
});
