import { expect, test } from './api';

test('every page has the same header, marking where you are', async ({ page }) => {
  for (const path of ['/', '/cv', '/albums']) {
    await page.goto(path);
    const nav = page.getByRole('navigation', { name: 'Site' });
    await expect(nav.getByRole('link')).toHaveText(['Jack Cooper-McEwan', 'CV', 'Albums']);
    await expect(nav.locator('[aria-current]')).toHaveCount(path === '/' ? 0 : 1);
  }
});

test('the home page leads to each section', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: /^Albums/ }).click();
  await expect(page).toHaveURL('/albums');
});

test('the CV comes from cv.yaml', async ({ page }) => {
  await page.goto('/cv');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jack Cooper-McEwan');
  await expect(page.getByRole('heading', { name: 'Guy Carpenter' })).toBeVisible();
});
