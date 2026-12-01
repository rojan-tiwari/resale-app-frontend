import { expect, test } from '@playwright/test';

/** A 1 x 1 pixel PNG: a real picture, so the server accepts it, and nothing to keep in the repository. */
const PHOTO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * The journey the specification names: register, sign in, create a listing, view it, mark it as sold. Everything goes through the screens;
 * nothing is set up behind them. A new person is made for every run (a unique address), so the test can be run again and again.
 */
test('a seller registers, signs in, posts an ad with a photo, sees it, and marks it as sold', async ({
  page,
  browser,
}) => {
  const stamp = Date.now();
  const email = `e2e-${stamp}@example.test`;
  const password = 'correct horse battery';
  const title = `E2E mountain bike ${stamp}`;

  // 1. Registration
  await page.goto('/auth/register');
  await page.locator('#register-displayName').fill('E2E Seller');
  await page.locator('#register-email').fill(email);
  await page.locator('#register-password').fill(password);
  await page.locator('#register-confirmPassword').fill(password);
  await page.locator('#register-acceptTerms').check();
  await page.locator('form:has(#register-email) button[type="submit"]').click();
  await expect(page.getByRole('heading', { name: 'Welcome, E2E Seller!' })).toBeVisible();

  // 2. Sign in (registration does not sign anybody in)
  await page.goto('/auth/login');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.locator('form:has(#login-email) button[type="submit"]').click();
  await expect(page.locator('app-user-menu')).toBeVisible();
  await expect(page.locator('app-user-menu')).toContainText('E2E Seller');

  // 3. Create a listing: the details, a photo, and publish
  await page.goto('/listings/new');
  await page.locator('#listing-title').fill(title);
  await page.locator('#listing-categoryId').selectOption({ index: 1 });
  const subcategory = page.locator('#listing-subcategoryId');
  if (await subcategory.isEnabled()) {
    await subcategory.selectOption({ index: 1 });
  }
  await page.locator('#listing-condition').selectOption({ index: 1 });
  await page.locator('#listing-price').fill('45000');
  await page
    .locator('#listing-description')
    .fill('Barely used mountain bike, 21 gears, new tyres. Can be seen in Baneshwor any evening.');
  await page.locator('#listing-provinceId').selectOption({ index: 1 });
  await expect(page.locator('#listing-districtId')).toBeEnabled();
  await page.locator('#listing-districtId').selectOption({ index: 1 });
  await page
    .locator('#listing-photo-input')
    .setInputFiles({ name: 'bike.png', mimeType: 'image/png', buffer: PHOTO });
  await page.getByRole('button', { name: /^(Publish|Submit for review)/ }).click();

  // 4. View it: the ad page, as its seller
  await expect(page).toHaveURL(/\/listings\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('Rs. 45,000')).toBeVisible();
  const adUrl = page.url();

  // ... and as a visitor, who sees it too (the marketplace is not set to ask for approval)
  const visitor = await browser.newContext();
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(adUrl);
  await expect(visitorPage.getByRole('heading', { name: title })).toBeVisible();
  await expect(
    visitorPage.getByRole('link', { name: 'Sign in to message the seller' }),
  ).toBeVisible();

  // 5. Mark it as sold
  await page.getByRole('button', { name: 'Mark as sold' }).click();
  await page.getByRole('button', { name: 'Yes, mark as sold' }).click();
  await expect(page.getByText('Sold').first()).toBeVisible();

  // ... after which the visitor can no longer see it
  await visitorPage.reload();
  await expect(visitorPage.getByRole('heading', { name: title })).toHaveCount(0);
  await expect(visitorPage.getByText(/not available|not found/i).first()).toBeVisible();
  await visitor.close();

  // ... and the seller finds it among their ads, marked as sold
  await page.goto('/listings/mine');
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
  await expect(page.getByText('Sold', { exact: true }).first()).toBeVisible();
});
