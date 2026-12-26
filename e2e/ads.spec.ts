import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/** Ads with the DEV test provider (`?testads`): hints, rewarded modal, rentals and banner placement. */
const KEY = 'cutwise.progress.v1';
const SHOTS = '/tmp/ads';
mkdirSync(SHOTS, { recursive: true });

/** Seed once (reloads keep what the app saved). `hintsUsed` counts today's already spent free hints. */
async function seed(page: Page, meta: { chips?: number; xp?: number; hintsUsed?: number } = {}) {
  await page.addInitScript(
    ([key, m]) => {
      if (localStorage.getItem(key)) return;
      const d = new Date();
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const used = (m as { hintsUsed?: number }).hintsUsed ?? 0;
      localStorage.setItem(key, JSON.stringify({ version: 1, levels: {}, settings: {}, meta: { v: 1, chips: 0, xp: 0, ...(m as object), hints: { day, used, extra: 0 } } }));
    },
    [KEY, meta] as const,
  );
}

const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').meta, KEY);

async function startLevel(page: Page, url = '/?testads') {
  await page.goto(url);
  await page.getByRole('button', { name: /^Start/ }).click();
  await expect(page.getByRole('group', { name: 'Cutting board' })).toBeVisible();
}

async function watchTestAd(page: Page) {
  const modal = page.getByRole('dialog', { name: 'Test ad · no real ad network' });
  await expect(modal).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Close (no reward)' })).toBeFocused();
  return modal;
}

test.describe('hints', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('free hints count down, one unlock covers all steps, and the sheet appears when none are left', async ({ page }) => {
    await seed(page, { hintsUsed: 1 });
    await startLevel(page);
    const hint = page.getByRole('button', { name: /^Hint/ });
    await expect(hint).toContainText('1 left today');
    await hint.click();
    await expect(page.locator('.hint-card')).toBeVisible();
    expect((await saved(page)).hints.used).toBe(2);
    await expect(page.getByRole('button', { name: /^Show cut/ })).not.toContainText('left today');
    await page.getByRole('button', { name: /^Show cut/ }).click(); // later steps cost nothing
    expect((await saved(page)).hints.used).toBe(2);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('out of hints: sheet, watching the test ad grants one; closing early does not', async ({ page }) => {
    await seed(page, { hintsUsed: 2 });
    await startLevel(page);
    const hint = page.getByRole('button', { name: /^Hint/ });
    await expect(hint).toContainText('none left today');
    await hint.click();
    const sheet = page.getByRole('dialog', { name: 'Need a hint?' });
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(700); // let the sheet animation settle
    await page.screenshot({ path: `${SHOTS}/hint-sheet.png` });

    await sheet.getByRole('button', { name: 'Watch a short ad for a hint' }).click();
    let modal = await watchTestAd(page);
    await modal.getByRole('button', { name: 'Close (no reward)' }).click();
    await expect(sheet.getByRole('status')).toContainText('closed early');
    expect((await saved(page)).hints.extra).toBe(0);

    await sheet.getByRole('button', { name: 'Watch a short ad for a hint' }).click();
    modal = await watchTestAd(page);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/test-ad-modal.png` });
    await modal.getByRole('button', { name: 'Collect reward' }).click({ timeout: 8000 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.hint-card')).toBeVisible();
    expect(await saved(page)).toMatchObject({ hints: { used: 3, extra: 1 } });
  });

  test('chips fallback pays 25 wood chips for a hint', async ({ page }) => {
    await seed(page, { hintsUsed: 2, chips: 40 });
    await startLevel(page);
    await page.getByRole('button', { name: /^Hint/ }).click();
    await page.getByRole('dialog', { name: 'Need a hint?' }).getByRole('button', { name: 'Use 25 wood chips' }).click();
    await expect(page.locator('.hint-card')).toBeVisible();
    expect(await saved(page)).toMatchObject({ chips: 15, hints: { used: 3, extra: 1 } });
  });

  test('without chips the sheet explains the price and Cancel closes it', async ({ page }) => {
    await seed(page, { hintsUsed: 2, chips: 5 });
    await startLevel(page);
    await page.getByRole('button', { name: /^Hint/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Need a hint?' });
    const pay = sheet.getByRole('button', { name: 'Use 25 wood chips' });
    await expect(pay).toHaveAttribute('aria-disabled', 'true');
    await expect(pay).toHaveAccessibleDescription('A hint costs 25 wood chips (you have 5).');
    await pay.click({ force: true });
    await expect(sheet.getByRole('status')).toHaveText('Need 20 more chips');
    await expect(sheet.getByRole('status')).toHaveText('', { timeout: 4000 });
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Hint/ })).toBeFocused();
  });
});

test('no provider: no banners, no reserved space, game still works', async ({ page }) => {
  await seed(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await startLevel(page, '/');
  await expect(page.getByTestId('ad-bottom')).toHaveCount(0);
  await expect(page.getByTestId('ad-side')).toHaveCount(0);
});

test.describe('banners', () => {
  test('mobile: bottom placeholder sits below the toolbar, clear of it and of the board', async ({ page }) => {
    await seed(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await startLevel(page);
    const banner = page.getByTestId('ad-bottom');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Test ad · no real ad network');
    await expect(page.getByTestId('ad-side')).toHaveCount(0);
    const [b, bar, board] = await Promise.all([banner.boundingBox(), page.getByRole('navigation', { name: 'Actions' }).boundingBox(), page.getByRole('group', { name: 'Cutting board' }).boundingBox()]);
    expect(b!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height + 8);
    expect(board!.y + board!.height).toBeLessThanOrEqual(bar!.y);
    expect(b!.y + b!.height).toBeLessThanOrEqual(844);
    await page.screenshot({ path: `${SHOTS}/mobile-game-banner.png` });

    // Sheets hide the ad but keep the layout still.
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(banner).toBeHidden();
    expect((await banner.boundingBox())?.y).toBeCloseTo(b!.y, 0);
  });

  test('desktop 1440×900: right-gutter placeholder, no bottom banner, board untouched', async ({ page }) => {
    await seed(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await startLevel(page);
    const side = page.getByTestId('ad-side');
    await expect(side).toBeVisible();
    await expect(page.getByTestId('ad-bottom')).toHaveCount(0);
    const [s, board] = await Promise.all([side.boundingBox(), page.getByRole('group', { name: 'Cutting board' }).boundingBox()]);
    expect(s!.x).toBeGreaterThanOrEqual(board!.x + board!.width + 8);
    expect(s!.x + s!.width).toBeLessThanOrEqual(1440);
    expect(s!.height).toBeLessThanOrEqual(600);
    await page.screenshot({ path: `${SHOTS}/desktop-side-ad.png` });
  });

  test('Settings: no banners; ads section with consent switch and disabled remove-ads', async ({ page }) => {
    await seed(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?testads');
    await expect(page.getByTestId('ad-side')).toBeVisible();
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByTestId('ad-side')).toHaveCount(0);
    const sw = page.getByRole('switch', { name: 'Personalised ads' });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await sw.click();
    expect((await saved(page)).adsConsent).toBe(true);
    await expect(page.getByRole('button', { name: /Remove ads/ })).toBeDisabled();
  });
});

test('shop: a rental theme unlocks after one test ad and shows its timer', async ({ page }) => {
  await seed(page, { xp: 2000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?testads');
  await page.getByRole('button', { name: /^Workshop/ }).first().click();
  const card = page.getByRole('listitem').filter({ hasText: 'Ink & halftone' });
  await expect(card).toContainText('Free for 24 h with an ad');
  await card.getByRole('button', { name: /Watch an ad · 24 h/ }).click();
  const modal = await watchTestAd(page);
  await modal.getByRole('button', { name: 'Collect reward' }).click({ timeout: 8000 });
  const reveal = page.getByRole('dialog', { name: 'Ink & halftone' });
  await expect(reveal).toContainText('Now in use for 24 h');
  await reveal.getByRole('button', { name: 'Nice!' }).click();
  await expect(card).toContainText(/Rented · Ends in (23|24) h/);
  await expect(card.getByRole('button', { name: /Ink & halftone: In use/ })).toHaveAttribute('aria-pressed', 'true');
  const m = await saved(page);
  expect(m.equipped.theme).toBe('inkpop');
  expect(m.rentals.inkpop - Date.now()).toBeGreaterThan(23 * 3_600_000);

  // An "ads" theme shows its progress and counts watches.
  const kyoto = page.getByRole('listitem').filter({ hasText: 'Kyoto ink' });
  await expect(kyoto).toContainText('0 of 3 ads');
});

test('no provider: no ad UI in the shop, hint sheet or settings', async ({ page }) => {
  await seed(page, { hintsUsed: 2, chips: 40 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: /^Workshop/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Kyoto ink' })).toBeVisible();
  await expect(page.getByText(/ads?\b/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Watch an ad|Renew/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^Back/ }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Ads' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: /^Start/ }).click();
  await page.getByRole('button', { name: /^Hint/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Need a hint?' });
  await expect(sheet.getByRole('button', { name: 'Use 25 wood chips' })).toBeFocused();
  await expect(sheet).not.toContainText(/\bads?\b/i);
});
