import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const KEY = 'cutwise.progress.v1';
const SHOTS = '/tmp/v07-shop';
mkdirSync(SHOTS, { recursive: true });

async function seed(page: Page, meta: object = {}, settings: object = {}) {
  await page.addInitScript(
    ([key, value]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    },
    [KEY, JSON.stringify({ version: 1, levels: {}, settings, meta: { v: 1, chips: 500, xp: 3000, earned: 500, cleared: [], owned: [], ...meta } })] as const,
  );
}

async function openShop(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: /^Workshop/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Workshop', level: 1 })).toBeVisible();
}

test('buying shows the reveal, focus lands on it, Escape closes and focus returns', async ({ page }) => {
  await seed(page);
  await openShop(page);
  await page.getByRole('button', { name: 'Buy Cherry', exact: true }).click();
  await page.getByRole('group', { name: 'Buy Cherry' }).getByRole('button', { name: 'Buy' }).click();

  const reveal = page.getByRole('dialog', { name: 'Cherry' });
  await expect(reveal).toBeVisible();
  await expect(reveal).toContainText('New wood');
  await expect(reveal).toContainText('Now in use');
  await expect(reveal.getByRole('button', { name: 'Nice!' })).toBeFocused();
  await expect(reveal.getByText('440 chips left')).toBeAttached();
  await expect(reveal.locator('[aria-hidden="true"] .unlock__chip').first()).toBeAttached();
  const box = await reveal.getByRole('button', { name: 'Nice!' }).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);

  await page.keyboard.press('Escape');
  await expect(reveal).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Cherry: (In use|Use)$/ })).toBeFocused();
});

test('a purchased theme applies live and the reveal screenshots in dark and light', async ({ page }) => {
  await seed(page);
  await openShop(page);
  const buy = async (name: string, theme: string, shot: string) => {
    await page.getByRole('button', { name: new RegExp(`^Buy ${name}`) }).click();
    await page.getByRole('group', { name: new RegExp(`^Buy ${name}`) }).getByRole('button', { name: 'Buy' }).click();
    const reveal = page.getByRole('dialog', { name });
    await expect(reveal).toContainText('New theme');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${SHOTS}/${shot}.png` });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${SHOTS}/${shot}-settled.png` });
    await reveal.getByRole('button', { name: 'Nice!' }).click();
  };
  await buy('Nordic birch', 'nordic', 'nordic-light');
  await buy('Forest cabin', 'forest', 'forest-dark');
});

test('reduced motion: no burst, still readable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page);
  await openShop(page);
  await page.getByRole('button', { name: 'Buy Cherry', exact: true }).click();
  await page.getByRole('group', { name: 'Buy Cherry' }).getByRole('button', { name: 'Buy' }).click();
  const reveal = page.getByRole('dialog', { name: 'Cherry' });
  await expect(reveal.locator('.unlock__chip').first()).toBeHidden();
  await expect(reveal).toContainText('440');
});

test('can’t afford / under rank: visible message that auto-hides, aria-disabled stays', async ({ page }) => {
  await seed(page, { chips: 20, xp: 150 });
  await openShop(page);
  const cherry = page.getByRole('button', { name: 'Buy Cherry', exact: true });
  await expect(cherry).toHaveAttribute('aria-disabled', 'true');
  await cherry.click({ force: true });
  const note = page.locator('.ws-note');
  await expect(note).toHaveText('Need 40 more chips');
  await expect(note).toBeVisible();
  await expect(page.getByTestId('live-region')).toContainText('Not enough chips for Cherry');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(note).toHaveCount(0, { timeout: 4000 });

  await page.getByRole('button', { name: 'Buy Ebony' }).click({ force: true });
  await expect(note).toHaveText('Unlocks at rank 8');
});

test('ad UI is absent by default and present with ?testads', async ({ page }) => {
  await seed(page);
  await openShop(page);
  await expect(page.getByRole('button', { name: /Watch an ad/ })).toHaveCount(0);
  await expect(page.getByText(/with an ad|\d of \d ads/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Buy Kyoto ink' })).toBeVisible();

  await page.goto('/?testads');
  await page.getByRole('button', { name: /^Workshop/ }).first().click();
  await expect(page.getByRole('button', { name: /Watch an ad/ }).first()).toBeVisible();
  await expect(page.getByText('0 of 3 ads')).toBeVisible();
});
