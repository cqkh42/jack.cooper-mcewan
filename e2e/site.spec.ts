import { readFileSync } from 'node:fs';
import { expect, test } from './api';

// Synced from GitHub, so the names can change without a pull request.
const projects: { name: string; href: string }[] = JSON.parse(readFileSync('site/data/projects.json', 'utf8'));

test('every page has the same header, leading home, to the projects, to About, to the CV and to Albums', async ({ page }) => {
  for (const path of ['/', '/cv', '/albums']) {
    await page.goto(path);
    const links = page.getByRole('navigation', { name: 'Site' }).getByRole('link');
    await expect(links).toHaveCount(5);
    await expect(links.nth(0)).toHaveAccessibleName('Home');
    await expect(links.nth(0)).toHaveAttribute('href', '/');
    await links.nth(1).click();
    await expect(page).toHaveURL('/#projects');
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeInViewport();
    await links.nth(2).click();
    await expect(page).toHaveURL('/#about');
    await expect(page.getByRole('heading', { name: 'About me' })).toBeInViewport();
    for (const [i, url] of [[3, '/cv'], [4, '/albums']] as const) {
      await expect(links.nth(i)).not.toHaveAttribute('aria-current');
      await links.nth(i).click();
      await expect(page).toHaveURL(url);
      await expect(links.nth(i)).toHaveAttribute('aria-current', 'page');
    }
  }
});

test('the home page leads to the CV and each project', async ({ page }) => {
  await page.goto('/');
  const main = page.getByRole('main');
  for (const name of ['GitHub', 'There’s more on my GitHub']) {
    await expect(main.getByRole('link', { name, exact: true })).toHaveAttribute('href', 'https://github.com/cqkh42');
  }
  await expect(main.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/in/jackcooper93');
  await expect(main.getByRole('link', { name: 'Email' })).toHaveAttribute('href', /^mailto:/);
  for (const { name, href } of projects) await expect(main.getByRole('link', { name })).toHaveAttribute('href', href);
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

test('the CV copies out as plain text, ready for a form', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/cv');
  const job = page.getByRole('article').filter({ has: page.getByRole('listitem') }).first();
  const button = job.getByRole('button');
  await button.click();
  await expect(button).toHaveText('copied');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const bullets = await job.getByRole('listitem').allTextContents();
  expect(copied.endsWith(bullets.map(b => `- ${b}`).join('\n'))).toBe(true);
  expect(copied).not.toContain('copied');
});

test('the CV prints with contact details and without the page’s controls', async ({ page }) => {
  await page.goto('/cv');
  const print = page.getByRole('button', { name: 'print or save as PDF' });
  await expect(print).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(print).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Site' })).toBeHidden();
  await expect(page.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('link', { name: /@/ })).toBeVisible();
});

test('every page has an icon, and a title, text and picture for when it is shared', async ({ page }) => {
  const site = 'https://jack.cooper-mcewan.com';
  for (const path of ['/', '/cv', '/albums']) {
    await page.goto(path);
    const og = (name: string) => page.locator(`meta[property="og:${name}"]`).getAttribute('content');
    expect(await og('title')).toBe(await page.title());
    expect(await og('description')).toBeTruthy();
    expect(await og('url')).toBe(site + path);
    await expect(page.locator('link[rel="icon"]')).toHaveCount(1);
    const icon = await page.locator('link[rel="icon"]').getAttribute('href');
    const picture = (await og('image'))!;
    expect(picture.startsWith(`${site}/`)).toBe(true);
    for (const file of [icon!, picture.slice(site.length)]) {
      expect(await page.evaluate(async url => (await fetch(url)).ok, file)).toBe(true);
    }
  }
});
