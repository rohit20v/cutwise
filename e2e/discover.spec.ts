import { test as base, expect, type Page } from '@playwright/test';
import { LEVELS } from '../src/game/levels/levelRegistry';
import { snap as shot } from './shots';

/**
 * Discoverability: the level-select track switcher, "New" notices on Home and tools, the tool coach
 * marks, and the rank-up "Try it in Workshop Rules" action.
 */

type Pt = [number, number];
interface DebugHook {
  engine: { level: { id: string; coach?: string }; pieces: unknown[]; cuts: number };
  renderer: { boardToScreen(p: Pt): Pt };
}
type DebugWindow = Window & { __cutwise?: DebugHook };

const KEY = 'cutwise.progress.v1';
const done = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1 };
const WORKSHOP_IDS = [
  'w-wave', 'w-floorboards', 'w-coat-hook', 'w-knotty-pine', 'w-two-offcuts', 'w-mirror-image', 'w-puzzle-piece',
  'w-burl', 'w-gable', 'w-tenon', 'w-battlements', 'w-long-board', 'w-glue-up',
];

const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() !== 'error' || /WebGL|GPU stall|GL Driver|swiftshader/i.test(msg.text())) return;
      errors.push(`console.error: ${msg.text()}`);
    });
    await use(errors);
    expect(errors, 'no console or page errors').toEqual([]);
  },
});

test.use({ viewport: { width: 390, height: 844 } });

async function seed(page: Page, xp: number, levels: string[] = [], meta: Record<string, unknown> = {}) {
  const save = {
    version: 1,
    levels: Object.fromEntries(levels.map((id) => [id, done])),
    settings: { sound: false, haptics: false, cutSnapping: true },
    meta: { v: 1, xp, ...meta },
  };
  await page.addInitScript(([k, v]) => localStorage.getItem(k) === null && localStorage.setItem(k, v), [KEY, JSON.stringify(save)] as const);
}

/** Screenshots wait for the route's view transition to finish. */
async function snap(target: Page, name: string) {
  await target.waitForFunction(() => !document.documentElement.dataset.vt);
  await target.waitForTimeout(400);
  await shot(target, name);
}

const tab = (page: Page, name: RegExp) => page.getByRole('tab', { name });
const settle = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
const toScreen = (page: Page, p: Pt) => page.evaluate((pt) => (window as DebugWindow).__cutwise!.renderer.boardToScreen(pt), p);

async function tap(page: Page, p: Pt) {
  const s = await toScreen(page, p);
  await page.mouse.click(s[0], s[1]);
}

async function drag(page: Page, from: Pt, to: Pt, steps = 12) {
  const [a, b] = await Promise.all([toScreen(page, from), toScreen(page, to)]);
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  await page.mouse.move(b[0], b[1], { steps });
  await page.mouse.up();
}

test.describe('track switcher', () => {
  test('shows one track at a time; locked tracks say why; arrow keys move between tabs', async ({ page, errors }) => {
    void errors;
    await page.goto('/');
    await page.getByRole('button', { name: 'All levels' }).click();
    const list = page.getByRole('tablist', { name: 'Level tracks' });
    await expect(list).toBeVisible();
    await expect(tab(page, /^Campaign/)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('region', { name: 'Workshop Rules' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Chapter 1' }).or(page.getByText('Chapter 1', { exact: true }))).toBeVisible();
    await expect(tab(page, /Round Logs.*Level \d+.*locked/)).toBeVisible();
    await expect(tab(page, /Workshop Rules.*Rank 3.*locked/)).toBeVisible();
    await snap(page, `discover-levels-campaign-${test.info().project.name}.png`);

    // Roving tabindex: only the selected tab is in the tab order; arrows select and move focus.
    await expect(tab(page, /Round Logs/)).toHaveAttribute('tabindex', '-1');
    await tab(page, /^Campaign/).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, /Round Logs/)).toBeFocused();
    await expect(tab(page, /Round Logs/)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('region', { name: 'Round Logs' })).toBeVisible();
    await page.keyboard.press('End');
    await expect(tab(page, /Workshop Rules/)).toBeFocused();
    await expect(page.getByRole('region', { name: 'Workshop Rules' })).toContainText('Reach rank 3');
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, /^Campaign/)).toBeFocused();
    await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'levels-tab-campaign');
    await snap(page, `discover-levels-locked-${test.info().project.name}.png`);
  });
});

test('Home and the tab flag newly unlocked Workshop Rules until it is opened', async ({ page, errors }) => {
  void errors;
  await seed(page, 160); // rank 3
  await page.goto('/');
  const all = page.getByRole('button', { name: /All levels/ });
  await expect(all).toContainText('New');
  await expect(all).toContainText('Workshop Rules unlocked');
  await snap(page, `discover-home-new-${test.info().project.name}.png`);

  // Always opens on Campaign; the tab itself says "New" until the track is opened.
  await all.click();
  await expect(tab(page, /^Campaign/)).toHaveAttribute('aria-selected', 'true');
  await expect(tab(page, /Workshop Rules/)).toContainText('New');
  await tab(page, /Workshop Rules/).click();
  await tab(page, /^Campaign/).click();
  await expect(tab(page, /Workshop Rules/)).not.toContainText('New');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('button', { name: /All levels/ })).not.toContainText('New');

  // Coming back from a level lands on the remembered track, so the tab itself says "New".
  await page.evaluate(
    ([k]) => {
      const s = JSON.parse(localStorage.getItem(k)!);
      s.meta.seen = { logs: 0, workshop: 0 };
      localStorage.setItem(k, JSON.stringify(s));
    },
    [KEY],
  );
  await page.reload();
  await page.getByRole('button', { name: /^Start/ }).click();
  await page.getByRole('button', { name: 'All levels' }).click();
  await expect(tab(page, /^Campaign/)).toHaveAttribute('aria-selected', 'true');
  await expect(tab(page, /Workshop Rules/)).toContainText('New');
  await snap(page, `discover-levels-new-${test.info().project.name}.png`);
});

test('tool coach: pick the tool, then use it; the "New" badge goes with first use', async ({ page, errors }) => {
  void errors;
  await seed(page, 5000, WORKSHOP_IDS);
  await page.goto('/');
  await page.getByRole('button', { name: 'All levels' }).click();
  await tab(page, /Workshop Rules/).click();
  await page.getByRole('button', { name: /^Level W10, / }).click();
  await page.waitForFunction(() => (window as DebugWindow).__cutwise?.engine.level.id === 'w-tenon');
  await settle(page);

  const chisel = page.getByRole('button', { name: /Chisel/ });
  await expect(chisel).toContainText('New'); // offered, never used
  await expect(page.getByRole('button', { name: /Jigsaw|Glue/ })).toHaveCount(0); // this level offers only the chisel

  // The level data has no coach yet (chapters 5–6 add it): set it on the live level object.
  await page.evaluate(() => {
    (window as DebugWindow).__cutwise!.engine.level.coach = 'chisel';
  });
  const coach = page.locator('.coach');
  await expect(coach).toContainText('New tool: Chisel', { timeout: 9000 }); // after the objective banner
  await expect(chisel).toHaveAttribute('data-coach', 'true');
  await expect(page.getByTestId('live-region')).toContainText('New tool: Chisel');
  await expect(coach).toHaveCSS('pointer-events', 'none');
  await snap(page, `discover-coach-pick-${test.info().project.name}.png`);

  await chisel.click();
  await expect(coach).toContainText('Tap right on an edge');
  await expect(chisel).not.toHaveAttribute('data-coach', 'true');
  await snap(page, `discover-coach-use-${test.info().project.name}.png`);

  await tap(page, [4.25, 13]);
  await expect(coach).toHaveCount(0);
  await expect(chisel).not.toContainText('New');
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).meta.tools, KEY);
  expect(saved).toEqual(['chisel']);
});

test('rank-up offers "Try it in Workshop Rules", which opens that track', async ({ page, errors }) => {
  void errors;
  await seed(page, 149); // one XP short of rank 3 (jigsaw + Workshop Rules)
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await page.waitForFunction(() => (window as DebugWindow).__cutwise?.engine.level.id === 'first-cut');
  await settle(page);
  await drag(page, [6, 12], [6, 16]);
  await page.getByRole('button', { name: /Move/ }).click();
  await drag(page, [4.5, 14], [6, 5], 20);

  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog.getByRole('list', { name: 'Milestones' })).toContainText('Rank 3');
  const tryIt = dialog.getByRole('button', { name: 'Try it in Workshop Rules' });
  await expect(tryIt).toBeVisible();
  await expect(tryIt).toBeEnabled();
  await page.waitForTimeout(1500); // the moments animate in
  await snap(page, `discover-rankup-${test.info().project.name}.png`);
  await tryIt.click();
  await expect(page.getByRole('heading', { name: 'Levels', level: 1 })).toBeVisible();
  await expect(tab(page, /Workshop Rules/)).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Level W1, Wave' })).toBeEnabled();
});

for (const [w, h] of [[360, 740], [390, 844]]) {
  test(`five tools fit the switch at ${w}px`, async ({ page, errors }) => {
    void errors;
    await page.setViewportSize({ width: w, height: h });
    await seed(page, 5000, LEVELS.filter((l) => l.id !== 'c5-boss').map((l) => l.id));
    await page.goto('/');
    await page.getByRole('button', { name: /^Continue/ }).click();
    await page.waitForFunction(() => (window as DebugWindow).__cutwise?.engine.level.id === 'c5-boss');
    await settle(page);
    const buttons = page.locator('.tool-switch button');
    await expect(buttons).toHaveCount(5);
    const boxes = await buttons.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ l: r.left, r: r.right, h: r.height })));
    boxes.forEach((b, i) => {
      expect(b.h).toBeGreaterThanOrEqual(44);
      if (i) expect(b.l).toBeGreaterThanOrEqual(boxes[i - 1].r - 0.5);
    });
    // No label spills out of its button.
    const spill = await page.locator('.tool-switch button').evaluateAll((els) =>
      els.filter((e) => e.scrollWidth > e.clientWidth + 1 || [...e.children].some((c) => c.getBoundingClientRect().right > e.getBoundingClientRect().right + 0.5)).length,
    );
    expect(spill).toBe(0);
    await page.waitForTimeout(5000); // objective banner, then the coach
    await snap(page, `discover-five-tools-${w}.png`);
  });
}
