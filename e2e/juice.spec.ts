import { test as base, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/** Game "moments": perfect-cut feedback and the counted-up completion sheet. */

type Pt = [number, number];
type DebugWindow = Window & { __cutwise?: { engine: { level: { id: string } }; renderer: { boardToScreen(p: Pt): Pt } } };

const PROGRESS_KEY = 'cutwise.progress.v1';
const done = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1 };
const SHOTS = '/tmp/juice';

const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !/WebGL|GPU stall|GL Driver|swiftshader/i.test(msg.text())) errors.push(msg.text());
    });
    await use(errors);
    expect(errors, 'no console or page errors').toEqual([]);
  },
});

/** Levels unlock in order: mark the first four done and start "Three Strips" (level 5). */
async function openThreeStrips(page: Page) {
  const levels = Object.fromEntries(['first-cut', 'stack', 'turn', 'slant'].map((id) => [id, done]));
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [PROGRESS_KEY, JSON.stringify({ version: 1, levels, settings: {} })]);
  await page.goto('/');
  await page.getByRole('button', { name: /^Continue/ }).click();
  await page.waitForFunction(() => (window as DebugWindow).__cutwise?.engine.level.id === 'three-strips');
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

const toScreen = (page: Page, p: Pt) => page.evaluate((pt) => (window as DebugWindow).__cutwise!.renderer.boardToScreen(pt), p);

async function drag(page: Page, from: Pt, to: Pt, steps = 12) {
  const [a, b] = await Promise.all([toScreen(page, from), toScreen(page, to)]);
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  await page.mouse.move(b[0], b[1], { steps });
  await page.mouse.up();
}

/** The designers' solution for Three Strips: two perfect cuts, then stack the strips. */
async function playPerfect(page: Page, afterCuts?: () => Promise<void>) {
  await drag(page, [4.5, 13], [4.5, 17]);
  await drag(page, [7.5, 13], [7.5, 17]);
  await afterCuts?.();
  await page.getByRole('button', { name: /Move/ }).click();
  await drag(page, [3, 15], [6, 2.5], 20);
  await drag(page, [6, 15], [6, 4.5], 20);
  await drag(page, [9, 15], [6, 6.5], 20);
}

test('perfect cuts: first is silent in the label, second shows "Perfect ×2"', async ({ page, errors }) => {
  void errors;
  mkdirSync(SHOTS, { recursive: true });
  await openThreeStrips(page);
  await drag(page, [4.5, 13], [4.5, 17]);
  await expect(page.getByTestId('live-region')).toContainText('Perfect cut');
  await expect(page.getByText(/^Perfect ×/)).toHaveCount(0);
  await drag(page, [7.5, 13], [7.5, 17]);
  const label = page.getByText('Perfect ×2');
  await expect(label).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/perfect-${test.info().project.name}.png` });
  await expect(label).toBeHidden({ timeout: 3000 });
});

test('completion sheet counts the score up and lands the stars', async ({ page, errors }) => {
  void errors;
  mkdirSync(SHOTS, { recursive: true });
  await openThreeStrips(page);
  await playPerfect(page);
  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog).toBeVisible();
  // Mid-count the score is below the final value; it ends on the real score.
  await expect(dialog.getByTestId('score')).toHaveText(/^\d+$/);
  const final = await dialog.getByTestId('score').evaluate((el) => (el as HTMLElement).dataset.final);
  await expect(dialog.getByTestId('score')).toHaveText(final!, { timeout: 4000 });
  await expect(dialog.getByRole('img', { name: '3 of 3 stars' })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/completion-${test.info().project.name}.png` });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('completion sheet shows final values immediately', async ({ page, errors }) => {
    void errors;
    await openThreeStrips(page);
    await playPerfect(page);
    const dialog = page.getByRole('dialog', { name: 'Level complete' });
    await expect(dialog).toBeVisible();
    const score = dialog.getByTestId('score');
    await expect(score).toHaveText(/^\d+$/);
    expect(await score.textContent()).toBe(await score.evaluate((el) => (el as HTMLElement).dataset.final));
    await expect(dialog.getByRole('img', { name: '3 of 3 stars' })).toBeVisible();
  });
});
