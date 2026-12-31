import { card, expect, test, tiles } from './api';

test('sorts, flips and finishes adding every tile', async ({ page }) => {
  await page.goto('/albums');
  await page.locator('#sort').selectOption('name');
  await expect(tiles(page).first()).toHaveAttribute('title', /^Album 001 /);
  await expect(tiles(page)).toHaveCount(300);
  await page.getByRole('button', { name: 'Z–A' }).click();
  await expect(tiles(page).first()).toHaveAttribute('title', /^Album 300 /);
  await expect(tiles(page)).toHaveCount(300);
  await expect(tiles(page).last()).toHaveAttribute('title', /^Album 001 /);
  expect(page.url()).toContain('?sort=name&order=desc');
});

test('a search made while tiles are still being added covers them all', async ({ page }) => {
  await page.goto('/albums?sort=name');
  await tiles(page).first().waitFor();
  const found = await page.evaluate(() => {
    const set = (sel: string, value: string, type: string) => {
      const field = document.querySelector(sel) as HTMLInputElement;
      field.value = value;
      field.dispatchEvent(new Event(type));
    };
    set('#sort', 'year', 'change');
    const before = document.querySelectorAll('#grid > li').length;
    set('#q', 'album 300', 'input');
    return [before < 300, document.querySelectorAll('#grid > li').length];
  });
  expect(found).toEqual([true, 300]);
  await expect(tiles(page)).toHaveCount(1);
});

test('filters, and divides rated from unrated', async ({ page }) => {
  await page.goto('/albums?sort=rating');
  await expect(page.locator('.divider')).toHaveText('Not rated yet · 290');
  await expect(tiles(page).first()).toHaveAttribute('title', /^Album 001 /);
  await page.locator('#filter').selectOption('rated');
  await expect(tiles(page)).toHaveCount(10);
  await expect(page.locator('.divider')).toHaveCount(0);
});

test('opens to the view in the URL', async ({ page }) => {
  await page.goto('/albums?sort=name&order=desc&show=rated&q=album');
  await expect(tiles(page)).toHaveCount(10);
  await expect(tiles(page).first()).toHaveAttribute('title', /^Album 010 /);
  await expect(page.locator('#q')).toHaveValue('album');
});

test('on a phone, search is a button that opens a box at the top of the screen', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto('/albums?sort=name');
  const search = page.locator('#q');
  const place = async () => (await search.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  const { height } = page.viewportSize() ?? { height: 0 };
  expect((await place()).width).toBeLessThan(50);
  await search.tap();
  await expect(search).toBeFocused();
  expect((await place()).y).toBeLessThan(60); // clear of the keyboard, however tall
  expect((await place()).width).toBeGreaterThan(250);
  await expect(page.locator('#sort')).toBeHidden();
  await search.fill('album 011');
  await expect(tiles(page)).toHaveCount(1);
  // A tap on the result opens it, and the bar comes back, still showing the search.
  await tiles(page).first().tap();
  await expect(card(page)).toContainText('Album 011');
  await page.keyboard.press('Escape');
  await expect(page.locator('#sort')).toBeVisible();
  expect((await place()).y).toBeGreaterThan(height / 2);
  expect((await place()).width).toBeGreaterThan(300);
});

test('on a phone, the controls come back after a search', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto('/albums?sort=name');
  const search = page.locator('#q');
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  await search.tap();
  await expect(page.locator('#filter')).toBeHidden();
  await page.getByRole('button', { name: 'Done' }).tap();
  await expect(page.locator('#filter')).toBeVisible();
  await expect(page.locator('#fold')).toBeVisible();
  // At once, with no moment where the box hangs over the page.
  await search.tap();
  expect(await page.evaluate(() => {
    document.getElementById('done')?.click();
    return document.querySelector('header')?.classList.contains('typing');
  })).toBe(false);
  // The keyboard opens, then closes leaving the box focused.
  await search.tap();
  await page.setViewportSize({ width, height: height - 300 });
  await expect(page.locator('#filter')).toBeHidden();
  await page.waitForTimeout(1100);
  await page.setViewportSize({ width, height: height - 340 });
  await page.setViewportSize({ width, height });
  await expect(page.locator('#filter')).toBeVisible();
});

test('on a phone, search never gets stuck half open', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto('/albums?sort=name');
  const search = page.locator('#q');
  const done = page.getByRole('button', { name: 'Done' });
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  // When the whole page loses focus, as when switching apps, the box is told so but is still the active element.
  await search.tap();
  await expect(done).toBeVisible();
  await search.evaluate(q => q.dispatchEvent(new FocusEvent('blur')));
  await expect(done).toBeHidden();
  await expect(page.locator('#filter')).toBeVisible();
  // It opens again after that.
  await search.tap();
  await expect(done).toBeVisible();
  // While it waits for a tap on a cover to land, it stays a whole box.
  expect(await page.evaluate(() => {
    document.getElementById('grid')?.dispatchEvent(new PointerEvent('pointerdown'));
    document.getElementById('q')?.blur();
    return document.getElementById('q')?.offsetWidth;
  })).toBeGreaterThan(200);
  await expect(done).toBeHidden();
  // Reopened while the last keyboard is still sliding away, it isn't taken for closed.
  await page.setViewportSize({ width, height: height - 300 });
  await search.tap();
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(100);
  await page.setViewportSize({ width, height: height - 300 });
  await expect(done).toBeVisible();
  await expect(search).toBeFocused();
});

test('the × clears the search, and leaves the focus as it was', async ({ page }) => {
  await page.goto('/albums?q=album+011');
  const search = page.locator('#q');
  const clear = page.getByRole('button', { name: 'Clear search' });
  await expect(tiles(page)).toHaveCount(1);
  await clear.click();
  await expect(tiles(page)).toHaveCount(300);
  await expect(search).not.toBeFocused();
  await expect(clear).toBeHidden();
  await search.click();
  await search.fill('album 012');
  await expect(tiles(page)).toHaveCount(1);
  await clear.click();
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
});

test('says when nothing matches', async ({ page }) => {
  await page.goto('/albums?q=nothing+like+this');
  await expect(page.getByText('No matches')).toBeVisible();
});

test('moves between tiles with the keyboard', async ({ page }) => {
  await page.goto('/albums?sort=name');
  await tiles(page).first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(tiles(page).nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(tiles(page).last()).toBeFocused();
  await page.keyboard.press('Home');
  await expect(tiles(page).first()).toBeFocused();
});

test('opens the card from a tile, steps through albums, and closes with Back', async ({ page }) => {
  await page.goto('/albums?sort=name');
  await tiles(page).first().click();
  await expect(card(page).getByRole('heading')).toHaveText('Album 001');
  expect(page.url()).toContain('?sort=name#album/1-album-001');
  await page.keyboard.press('ArrowRight');
  await expect(card(page).getByRole('heading')).toHaveText('Album 002');
  await page.goBack();
  await expect(card(page)).toBeHidden();
  await expect(tiles(page).nth(1)).toBeFocused();
});

test('opens the card a link points at', async ({ page }) => {
  await page.goto('/albums#album/42-an-old-title');
  await expect(card(page).getByRole('heading')).toHaveText('Album 042');
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await expect.poll(() => new URL(page.url()).hash).toBe('');
});

test('offers another go when the albums cannot be loaded', async ({ page, api }) => {
  api.readStatus = 500;
  await page.goto('/albums');
  const again = page.getByRole('button', { name: 'Try again' });
  await expect(again).toBeVisible();
  api.readStatus = 200;
  await again.click();
  await expect(tiles(page)).toHaveCount(300);
});

test('picks up ratings made elsewhere when the app is reopened', async ({ page, api }) => {
  await page.clock.install();
  await page.goto('/albums?sort=name');
  await expect(tiles(page).first()).toBeVisible();
  api.albums[1].rating = 1;
  api.albums[1].ratedAt = '2026-05-05T00:00:00.000Z';
  await page.clock.fastForward(120_000);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('#grid > li').nth(1).locator('.badge')).toContainText('Rated 1 of 5');
});
