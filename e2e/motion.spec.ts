import { test, expect, type Page } from '@playwright/test';

const startGame = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
};

const countViewTransitions = (page: Page) =>
  page.addInitScript(() => {
    const w = window as Window & { __vt?: number };
    w.__vt = 0;
    const orig = document.startViewTransition?.bind(document);
    if (orig) document.startViewTransition = ((cb: never) => ((w.__vt = (w.__vt ?? 0) + 1), orig(cb))) as typeof document.startViewTransition;
  });
const transitions = (page: Page) => page.evaluate(() => (window as Window & { __vt?: number }).__vt);

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('sheets close instantly and route changes do not use a view transition', async ({ page }) => {
    await countViewTransitions(page);
    await startGame(page);
    await page.getByRole('button', { name: 'Pause' }).click();
    const dialog = page.getByRole('dialog', { name: 'Paused' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    // Gone on the very next frame: no closing state, no timer.
    await expect(dialog).toHaveCount(0, { timeout: 100 });
    expect(await transitions(page)).toBe(0);
  });
});

test('route changes animate, stay interactive and move focus to the new heading', async ({ page }) => {
  await countViewTransitions(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Levels' }).first().click();
  await expect(page.getByRole('heading', { name: 'Levels', level: 1 })).toBeFocused();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeFocused();
  await expect(page.locator('html')).not.toHaveAttribute('data-vt', /.+/);
  expect(await transitions(page)).toBe(2);
});

test('a closing sheet plays an exit, then unmounts and returns focus to the opener', async ({ page }) => {
  await startGame(page);
  const pause = page.getByRole('button', { name: 'Pause' });
  await pause.click();
  const dialog = page.getByRole('dialog', { name: 'Paused' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.scrim')).toHaveAttribute('data-closing', '');
  await expect(dialog).toHaveCount(0);
  await expect(pause).toBeFocused();
});

test('Settings → Motion → Reduce persists, sets data-motion and stills the hero plank', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => page.locator('.hp__stage').getAttribute('data-mode'), { timeout: 8000 }).toBe('idle'); // live chunk took over
  await page.getByRole('button', { name: 'Settings' }).click();
  const group = page.getByRole('radiogroup', { name: 'Motion' });
  await expect(group.getByRole('radio', { name: /^Match system/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).not.toHaveAttribute('data-motion', /.*/);
  await group.getByRole('radio', { name: /^Reduce/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce');
  await page.keyboard.press('Home');
  await expect(group.getByRole('radio', { name: /^Match system/ })).toBeFocused();
  await page.keyboard.press('End');
  await expect(group.getByRole('radio', { name: /^Reduce/ })).toBeFocused();

  await countViewTransitions(page);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce');
  await expect(page.locator('.hp__stage')).toHaveAttribute('data-mode', 'off', { timeout: 8000 });
  expect(await page.locator('.hp__a').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  // Route changes skip the view transition too.
  await page.getByRole('button', { name: 'Levels' }).first().click();
  await expect(page.getByRole('heading', { name: 'Levels', level: 1 })).toBeVisible();
  expect(await transitions(page)).toBe(0);
  expect(errors).toEqual([]);
});
