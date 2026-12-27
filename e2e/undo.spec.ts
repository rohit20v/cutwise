import { expect, test, type Page } from '@playwright/test';
import { snap } from './shots';

/** Limited undos: 2 per attempt (campaign past the coached levels), +1 for an ad or 15 chips, Restart resets. */
const KEY = 'cutwise.progress.v1';
type Pt = [number, number];
type W = Window & { __cutwise?: { engine: { level: { solution: { type: string; from: Pt; to: Pt }[] }; tryCut(a: Pt, b: Pt): { ok: boolean }; undosLeft: number | null; stats: { undos: number } } } };

test.use({ viewport: { width: 390, height: 844 } });

const done = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1 };

/** Coached levels 1–3 are cleared, so Continue opens level 4 (limited). */
async function seed(page: Page, chips: number) {
  await page.addInitScript(
    ([key, c]) => {
      if (localStorage.getItem(key)) return;
      const d = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1 };
      localStorage.setItem(key, JSON.stringify({ version: 1, levels: { 'first-cut': d, stack: d, turn: d }, settings: {}, meta: { v: 1, chips: c, xp: 0 } }));
    },
    [KEY, chips] as const,
  );
}
void done;

const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').meta, KEY);

async function startLimited(page: Page, url = '/') {
  await page.goto(url);
  await page.getByRole('button', { name: /^Continue|^Start/ }).click();
  await page.waitForFunction(() => (window as W).__cutwise?.engine.level.solution.length);
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  await page.evaluate(() => {
    const e = (window as W).__cutwise!.engine;
    const first = e.level.solution.find((s) => s.type === 'cut')!;
    if (!e.tryCut(first.from, first.to).ok) throw new Error('cut rejected');
  });
}

/** Undo, Redo, Undo… until the allowance (2) is used; the board has one action to undo each time. */
async function useUpUndos(page: Page) {
  const undo = page.getByRole('button', { name: /^Undo/ });
  await expect(undo).toHaveAccessibleName('Undo · 2 left');
  await expect(undo).toContainText('Undo · 2');
  await undo.click();
  await expect(undo).toHaveAccessibleName('Undo · 1 left');
  await page.getByRole('button', { name: 'Redo' }).click(); // redo is free
  await expect(undo).toHaveAccessibleName('Undo · 1 left');
  await undo.click();
  await expect(undo).toHaveAccessibleName('Undo · 0 left, opens options');
  await page.getByRole('button', { name: 'Redo' }).click();
}

test('two undos, then a sheet; chips buy one more (no ad provider)', async ({ page }) => {
  await seed(page, 100);
  await startLimited(page);
  await snap(page, 'undo-button-2.png');
  await useUpUndos(page);
  await page.getByRole('button', { name: /^Undo/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Out of undos' });
  await expect(sheet).toBeVisible();
  // Focus lands on a safe action, never on paying; the copy follows the allowance.
  await expect(sheet.getByRole('button', { name: 'Cancel', exact: true }).last()).toBeFocused();
  await expect(sheet).toHaveAccessibleDescription('Each attempt allows 2 undos. Restart is free and gives you 2 fresh ones.');
  await expect(sheet.getByRole('button', { name: /Watch an ad/ })).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Restart' })).toBeVisible();
  await snap(page, 'undo-sheet-chips.png');
  await sheet.getByRole('button', { name: 'Use 15 wood chips for 1 more' }).click();
  await expect(sheet).toHaveCount(0);
  expect((await saved(page)).chips).toBe(85);
  await expect(page.getByRole('button', { name: /^Undo/ })).toHaveAccessibleName('Undo · 1 left');
  expect(await page.evaluate(() => (window as W).__cutwise!.engine.stats.undos)).toBe(2);
});

test('keyboard undo at zero opens the sheet; short of chips is refused without spending', async ({ page }) => {
  await seed(page, 5);
  await startLimited(page);
  await useUpUndos(page);
  await page.keyboard.press('Control+z');
  const sheet = page.getByRole('dialog', { name: 'Out of undos' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: /Use 15 wood chips/ }).click({ force: true });
  await expect(sheet.getByRole('status')).toContainText('Need 10 more chips');
  expect((await saved(page)).chips).toBe(5);
  await sheet.getByRole('button', { name: 'Cancel', exact: true }).last().click();
  await expect(sheet).toHaveCount(0);
  // The refused presses took nothing back.
  expect(await page.evaluate(() => (window as W).__cutwise!.engine.stats.undos)).toBe(2);
});

test('Restart from the sheet resets the allowance to 2', async ({ page }) => {
  await seed(page, 0);
  await startLimited(page);
  await useUpUndos(page);
  await page.getByRole('button', { name: /^Undo/ }).click();
  await page.getByRole('dialog', { name: 'Out of undos' }).getByRole('button', { name: 'Restart' }).click();
  await expect(page.getByRole('dialog', { name: 'Out of undos' })).toHaveCount(0);
  expect(await page.evaluate(() => (window as W).__cutwise!.engine.undosLeft)).toBe(2);
});

test('with ?testads a rewarded ad grants one more undo (chips stay offered)', async ({ page }) => {
  await seed(page, 100);
  await startLimited(page, '/?testads');
  await useUpUndos(page);
  await page.getByRole('button', { name: /^Undo/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Out of undos' });
  await expect(sheet.getByRole('button', { name: 'Use 15 wood chips for 1 more' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Watch an ad for 1 more' }).click();
  await page.getByRole('dialog', { name: 'Test ad · no real ad network' }).getByRole('button', { name: 'Collect reward' }).click({ timeout: 8000 });
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Undo/ })).toHaveAccessibleName('Undo · 1 left');
  expect((await saved(page)).chips).toBe(100);
});

test('coached level 1 has unlimited undos (plain "Undo")', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeVisible();
});
