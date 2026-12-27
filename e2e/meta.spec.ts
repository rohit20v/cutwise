import { expect, test, type Page } from '@playwright/test';

const KEY = 'cutwise.progress.v1';
const save = {
  version: 1,
  levels: {},
  settings: {},
  meta: { v: 1, chips: 200, xp: 150, earned: 200, streak: 3, bestStreak: 3, cleared: [], owned: [], achievements: { 'first-cut': '2026-01-02' } },
};

/** Seed once; reloads keep whatever the app has saved since. */
async function seed(page: Page) {
  await page.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    },
    [KEY, JSON.stringify(save)],
  );
}

async function openWorkshop(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /^Workshop$/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Workshop', level: 1 })).toBeVisible();
}

test('home badge shows chips, rank and streak and opens the workshop', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  const badge = page.getByRole('button', { name: /^Workshop: 200 wood chips, rank 3, streak 3$/ });
  await expect(badge).toBeVisible();
  await badge.click();
  await expect(page.getByRole('tablist', { name: 'Workshop sections' })).toBeVisible();
});

test('buy and equip a species, and it persists across reload', async ({ page }) => {
  await seed(page);
  await openWorkshop(page);

  await page.getByRole('button', { name: 'Buy Cherry', exact: true }).click(); // Cherry
  const dialog = page.getByRole('group', { name: 'Buy Cherry' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Buy' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Buy' }).click();

  await expect(page.getByTestId('live-region')).toContainText('Bought and equipped Cherry');
  await page.getByRole('dialog', { name: 'Cherry' }).getByRole('button', { name: 'Nice!' }).click();
  await expect(page.getByRole('button', { name: /^Cherry: (In use|Use)$/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('img', { name: '140 wood chips' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: /^Workshop: 140 wood chips/ }).click();
  await expect(page.getByRole('button', { name: /^Cherry: (In use|Use)$/ })).toHaveAttribute('aria-pressed', 'true');
  const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).meta, KEY);
  expect(stored).toMatchObject({ chips: 140, owned: ['cherry'], equipped: { wood: 'cherry' } });

  await page.getByRole('button', { name: /^Level’s own wood: Use$/ }).click();
  await expect(page.getByRole('button', { name: /^Cherry: (In use|Use)$/ })).toHaveAttribute('aria-pressed', 'false');
});

test('insufficient chips and locked ranks explain themselves and escape cancels the confirm', async ({ page }) => {
  await seed(page);
  await openWorkshop(page);
  const ebony = page.getByRole('button', { name: 'Buy Ebony' });
  await expect(ebony).toHaveAttribute('aria-disabled', 'true');
  await ebony.click({ force: true });
  await expect(page.getByTestId('live-region')).toContainText('Ebony needs rank 8');

  const maple = page.getByRole('button', { name: 'Buy Maple', exact: true });
  await maple.click();
  await expect(page.getByRole('group', { name: 'Buy Maple' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', { name: 'Buy Maple' })).toHaveCount(0);
  await expect(maple).toBeFocused();
});

test('tabs are keyboard navigable and every panel renders', async ({ page }) => {
  await seed(page);
  await openWorkshop(page);
  const tab = (name: string, exact = false) => page.getByRole('tab', { name, exact });

  await tab('Shop', true).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab('Library')).toBeFocused();
  await expect(tab('Library')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText('species found');

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tabpanel')).toContainText('unlocked');
  await expect(page.getByRole('heading', { name: 'First cut' })).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(tab('Rank')).toBeFocused();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(page.getByRole('tabpanel')).toContainText('Rank 3');

  await page.keyboard.press('ArrowRight');
  await expect(tab('My Workshop')).toBeFocused();
  await expect(page.getByRole('tabpanel')).toContainText('pieces');

  await page.keyboard.press('ArrowRight');
  await expect(tab('Shop', true)).toBeFocused();
  await page.keyboard.press('End');
  await expect(tab('My Workshop')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Home');
  await expect(tab('Shop', true)).toHaveAttribute('aria-selected', 'true');
});
