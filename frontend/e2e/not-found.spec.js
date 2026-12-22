import { test, expect } from '@playwright/test';

test('a wrong address shows a way back', async ({ page }) => {
  await page.goto('/no/such/page');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to Tracks' }).click();
  await expect(page).toHaveURL(/\/tracks$/);
});
