import { test as base, expect, type Page } from '@playwright/test';
import { snap } from './shots';

/** Chapters, boss planks and the milestone moments on the completion sheet. */

type Pt = [number, number];
type DebugWindow = Window & { __cutwise?: { engine: { level: { id: string } }; renderer: { boardToScreen(p: Pt): Pt } } };

const KEY = 'cutwise.progress.v1';
const done = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1 };
const FIRST_NINE = ['first-cut', 'stack', 'turn', 'slant', 'three-strips', 'triangle', 'long-way-round', 'lean-to', 'cross'];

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

test.use({ viewport: { width: 390, height: 844 } });

/** Levels 1–9 done, so the boss ("House", level 10) is next. `meta` is merged over a 3-star-streak-of-6 save. */
async function seedBossNext(page: Page, meta: Record<string, unknown> = {}) {
  const save = {
    version: 1,
    levels: Object.fromEntries(FIRST_NINE.map((id) => [id, done])),
    settings: {},
    meta: { v: 1, chips: 10, xp: 40, earned: 10, streak: 6, bestStreak: 6, cleared: FIRST_NINE, ...meta },
  };
  await page.addInitScript(([k, v]) => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, v);
  }, [KEY, JSON.stringify(save)]);
}

const toScreen = (page: Page, p: Pt) => page.evaluate((pt) => (window as DebugWindow).__cutwise!.renderer.boardToScreen(pt), p);

async function drag(page: Page, from: Pt, to: Pt, steps = 12) {
  const [a, b] = await Promise.all([toScreen(page, from), toScreen(page, to)]);
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  await page.mouse.move(b[0], b[1], { steps });
  await page.mouse.up();
}

async function openBoss(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /^Continue/ }).click();
  await page.waitForFunction(() => (window as DebugWindow).__cutwise?.engine.level.id === 'house');
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

/** The designers' solution for House: two roof cuts, then drop the house onto the outline. */
async function solveHouse(page: Page) {
  await drag(page, [3.5, 12.5], [6.5, 9.5]);
  await drag(page, [5.5, 9.5], [8.5, 12.5]);
  await page.getByRole('button', { name: /Move/ }).click();
  await drag(page, [6, 14], [6, 6], 20);
}

test('level select: four chapters of ten, each with a boss tile marked by icon and text', async ({ page, errors }) => {
  void errors;
  await seedBossNext(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'All levels' }).click();
  await expect(page.getByRole('heading', { name: 'Levels', level: 1 })).toBeVisible();

  for (const name of ['Apprentice Bench', 'Joiner’s Row', 'Craftsman’s Loft', 'Master’s Hall']) {
    await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
  }
  const first = page.getByRole('region', { name: 'Apprentice Bench' });
  await expect(first).toContainText('Chapter 1');
  await expect(first).toContainText('9/10 solved');
  await expect(first).toContainText('27/30 stars');

  const bosses = page.getByRole('button', { name: /, boss plank/ });
  await expect(bosses).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Level 10, House, boss plank' })).toBeEnabled();
  await expect(page.getByRole('button', { name: /^Level 20, Mitre Frame, boss plank, locked/ })).toBeDisabled();
  await expect(bosses.first()).toContainText('Boss plank'); // visible text, not colour alone
  await expect(page.getByRole('region', { name: 'Joiner’s Row' })).toContainText('Opens after the boss plank, House');

  await bosses.first().scrollIntoViewIfNeeded();
  await snap(page, `chapters-level-select-${test.info().project.name}.png`);
});

test('boss start shows the Boss plank eyebrow', async ({ page, errors }) => {
  void errors;
  await seedBossNext(page);
  await openBoss(page);
  await expect(page.getByText('Boss plank · Level 10', { exact: true })).toBeVisible();
  await expect(page.getByTestId('live-region')).toContainText('Boss plank · Level 10, House');
  await snap(page, `chapters-boss-start-${test.info().project.name}.png`);
});

test('first boss clear: chapter complete, rank up and 7-streak fold into one sheet, once', async ({ page, errors }) => {
  void errors;
  await seedBossNext(page);
  await openBoss(page);
  await solveHouse(page);

  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog).toBeVisible();
  const next = dialog.getByRole('button', { name: 'Next level' });
  await expect(next).toBeFocused();
  await expect(next).toBeEnabled(); // never blocked while the moments play

  const moments = dialog.getByRole('list', { name: 'Milestones' });
  await expect(moments.getByText('Chapter 1 complete')).toBeVisible();
  await expect(moments).toContainText('Apprentice Bench · +25 bonus chips');
  await expect(moments).toContainText('Rank 2 · Apprentice');
  await expect(moments).toContainText('7 in a row');
  await expect(dialog.getByRole('status').first()).toContainText('Chapter 1 complete', { timeout: 4000 });
  // The matching "chapter complete" achievement is not listed twice.
  await expect(dialog.getByText('Apprentice Bench complete')).toHaveCount(0);
  await page.waitForTimeout(2500);
  await snap(dialog, `chapters-chapter-complete-${test.info().project.name}.png`);

  const meta = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).meta, KEY);
  expect(meta.chapters).toEqual(['apprentice']);
  expect(meta.bestStreak).toBe(7);
  const before = meta.chips as number;
  expect(before).toBeGreaterThanOrEqual(10 + 25);

  // Replaying the boss pays the flat replay amount and no moment.
  await dialog.getByRole('button', { name: 'Replay' }).click();
  await page.waitForFunction(() => (window as DebugWindow).__cutwise?.engine.level.id === 'house');
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  await solveHouse(page);
  const again = page.getByRole('dialog', { name: 'Level complete' });
  await expect(again).toBeVisible();
  await expect(again.getByRole('list', { name: 'Milestones' })).toHaveCount(0);
  const after = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).meta, KEY);
  expect(after.chapters).toEqual(['apprentice']);
  expect(after.chips - before).toBe(3);
});

test('reduced motion: moments are present at once and announced', async ({ page, errors }) => {
  void errors;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedBossNext(page);
  await openBoss(page);
  await solveHouse(page);
  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog.getByRole('list', { name: 'Milestones' })).toContainText('Chapter 1 complete');
  await expect(dialog.getByRole('status').first()).toContainText('Chapter 1 complete', { timeout: 1500 });
  const anim = await dialog.locator('.moment').first().evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe('none');
});

test('players who cleared the boss before chapters existed get no chapter moment', async ({ page, errors }) => {
  void errors;
  await seedBossNext(page, { cleared: [...FIRST_NINE, 'house'], streak: 0, bestStreak: 0, xp: 0 });
  await page.addInitScript(
    ([k]) => {
      const s = JSON.parse(localStorage.getItem(k)!);
      s.levels.house = { completed: true, stars: 1, bestCuts: 2, bestScore: 500, bestWastePct: 0.4, plays: 1 };
      localStorage.setItem(k, JSON.stringify(s));
    },
    [KEY],
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'All levels' }).click();
  await page.getByRole('button', { name: 'Level 10, House, boss plank' }).click();
  await page.waitForFunction(() => (window as DebugWindow).__cutwise?.engine.level.id === 'house');
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  await solveHouse(page);
  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('list', { name: 'Milestones' })).toHaveCount(0);
});
