import { expect, test } from './api';

test('every page but the home page has the same header, marking where you are', async ({ page }) => {
  for (const path of ['/cv', '/albums']) {
    await page.goto(path);
    const nav = page.getByRole('navigation', { name: 'Site' });
    await expect(nav.getByRole('link')).toHaveText(['Jack Cooper-McEwan', 'CV', 'Albums']);
    await expect(nav.locator('[aria-current]')).toHaveCount(1);
  }
  await page.goto('/');
  await expect(page).toHaveTitle('Jack Cooper-McEwan');
  await expect(page.getByRole('navigation')).toHaveCount(0);
});

test('the home page leads to the CV and each project', async ({ page }) => {
  await page.goto('/');
  const main = page.getByRole('main');
  await expect(main.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/cqkh42');
  await expect(main.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/in/jackcooper93');
  await expect(main.getByRole('link', { name: 'Email' })).toHaveAttribute('href', /^mailto:/);
  for (const name of [/^Albums/, /^K-means/, /^Advent of Code/]) await expect(main.getByRole('link', { name })).toBeVisible();
  await main.getByRole('link', { name: 'CV' }).click();
  await expect(page).toHaveURL('/cv');
  await page.goBack();
  await page.getByRole('main').getByRole('link', { name: /^Albums/ }).click();
  await expect(page).toHaveURL('/albums');
});

test('the CV comes from cv.yaml', async ({ page }) => {
  await page.goto('/cv');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jack Cooper-McEwan');
  await expect(page.getByRole('heading', { name: 'Guy Carpenter' })).toBeVisible();
});
