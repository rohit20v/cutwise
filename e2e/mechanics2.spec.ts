import { test as base, expect, type Page } from '@playwright/test';
import { LEVELS } from '../src/game/levels/levelRegistry';
import { snap } from './shots';

/**
 * Chapters 8–13: the lathe, mirror, night, conveyor, warp and dovetail intro levels, played through the
 * real controls (buttons, strokes, taps). Board coordinates map to client pixels via `window.__cutwise`.
 */

type Pt = [number, number];
interface DebugHook {
  engine: {
    level: { id: string };
    pieces: { id: string }[];
    cuts: number;
    solved: boolean;
    beltTime: number;
    assisted: boolean;
  };
  renderer: { boardToScreen(p: Pt): Pt };
}
type DebugWindow = Window & { __cutwise?: DebugHook };

const KEY = 'cutwise.progress.v1';
const done = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1 };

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

/** Every campaign level before `id` completed, so Continue opens it. */
async function openLevel(page: Page, id: string, extra: Record<string, string> = {}) {
  const before = LEVELS.slice(0, LEVELS.findIndex((l) => l.id === id)).map((l) => l.id);
  const save = { version: 1, levels: Object.fromEntries(before.map((l) => [l, done])), settings: { sound: false, haptics: false, cutSnapping: true }, meta: { v: 1, xp: 5000, cleared: before } };
  await page.addInitScript(
    ([k, v, more]) => {
      localStorage.setItem(k, v);
      for (const [mk, mv] of Object.entries(JSON.parse(more) as Record<string, string>)) localStorage.setItem(mk, mv);
    },
    [KEY, JSON.stringify(save), JSON.stringify(extra)] as const,
  );
  await page.goto('/');
  await page.getByRole('button', { name: /^Continue/ }).click();
  await page.waitForFunction((lid) => (window as DebugWindow).__cutwise?.engine.level.id === lid, id);
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

const toScreen = (page: Page, p: Pt) => page.evaluate((pt) => (window as DebugWindow).__cutwise!.renderer.boardToScreen(pt), p);

async function stroke(page: Page, pts: Pt[], steps = 12) {
  const [first, ...rest] = pts;
  const a = await toScreen(page, first);
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  for (const p of rest) {
    const s = await toScreen(page, p);
    await page.mouse.move(s[0], s[1], { steps });
  }
  await page.mouse.up();
}

async function tap(page: Page, p: Pt) {
  const s = await toScreen(page, p);
  await page.mouse.click(s[0], s[1]);
}

const state = (page: Page) =>
  page.evaluate(() => {
    const e = (window as DebugWindow).__cutwise!.engine;
    return { pieces: e.pieces.length, cuts: e.cuts, solved: e.solved, belt: e.beltTime, assisted: e.assisted };
  });

const solvedDialog = (page: Page) => page.getByRole('dialog', { name: 'Level complete' });

test('lathe: Cut and Turn buttons square the blank, then it lifts onto the outline', async ({ page, errors }) => {
  void errors;
  await openLevel(page, 'c8-squaring');
  const lathe = page.getByRole('group', { name: 'Lathe' });
  const cut = lathe.getByRole('button', { name: 'Cut' });
  const turn = lathe.getByRole('button', { name: /Turn 90°/ });
  // Freehand saw strokes don't touch stock on the lathe.
  await stroke(page, [[2.5, 12.5], [9.5, 12.5]]);
  await expect(page.getByRole('status').filter({ hasText: 'use Turn and Cut' })).toBeVisible();
  expect((await state(page)).cuts).toBe(0);

  await cut.click();
  await turn.click();
  await cut.click();
  await expect(lathe).toContainText('90°');
  await snap(page, 'c8-lathe.png');
  await page.keyboard.press('t'); // keyboard turn
  await expect(lathe).toContainText('180°');
  await cut.click();
  await turn.click();
  await cut.click();
  expect(await state(page)).toMatchObject({ cuts: 4, pieces: 5 });

  await page.getByRole('button', { name: /Move/ }).click();
  await stroke(page, [[6, 12.5], [6, 4]], 20);
  await expect(solvedDialog(page)).toBeVisible();
  await expect(cut).toBeDisabled();
});

test('mirror: centre the board on the mirror, one stroke cuts both eaves', async ({ page, errors }) => {
  void errors;
  await openLevel(page, 'c9-gable');
  await page.getByRole('button', { name: /Move/ }).click();
  await stroke(page, [[7, 14], [6, 14]], 10);
  await page.getByRole('button', { name: /Saw/ }).click();
  // Mid-stroke: the reflected preview is drawn across the mirror line.
  const a = await toScreen(page, [1.5, 14.5]);
  const b = await toScreen(page, [4.5, 11.5]);
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  await page.mouse.move(b[0], b[1], { steps: 12 });
  await snap(page, 'c9-mirror.png');
  await page.mouse.up();
  expect(await state(page)).toMatchObject({ cuts: 2, pieces: 3 });
  await page.getByRole('button', { name: /Move/ }).click();
  await stroke(page, [[6, 14.5], [6, 5.5]], 20);
  await expect(solvedDialog(page)).toBeVisible();
});

test('night: the outline goes dark after the preview; the board is solvable by memory', async ({ page, errors }) => {
  void errors;
  await openLevel(page, 'c10-t-square');
  expect((await state(page)).assisted).toBe(false);
  await page.waitForTimeout(3300); // past the 3 s preview
  const lamp = await toScreen(page, [5, 6]);
  await page.mouse.move(lamp[0], lamp[1]);
  await snap(page, 'c10-night.png');

  await stroke(page, [[1.5, 14], [10.5, 14]]);
  await page.getByRole('button', { name: /Move/ }).click();
  await stroke(page, [[6, 13], [6, 3]], 20);
  await page.getByRole('button', { name: /Saw/ }).click();
  await stroke(page, [[6, 13.6], [6, 16.4]]);
  await page.getByRole('button', { name: /Move/ }).click();
  await stroke(page, [[4, 15], [6, 5]], 20);
  await stroke(page, [[8, 15], [6, 7]], 20);
  await expect(solvedDialog(page)).toBeVisible();
});

test('night: assisted cutting keeps the board lit', async ({ page, errors }) => {
  void errors;
  await openLevel(page, 'c10-t-square', { 'cutwise.a11y.assistedCutting': '1' });
  await expect.poll(async () => (await state(page)).assisted).toBe(true);
});

test('conveyor: stop, step the belt until the boards line up, one gang cut halves both', async ({ page, errors }) => {
  void errors;
  await openLevel(page, 'c11-gang-saw');
  const belt = page.getByRole('group', { name: 'Conveyor belt' });
  await expect(belt).toContainText('Running');
  await expect.poll(async () => (await state(page)).belt).toBeGreaterThan(0);
  await belt.getByRole('button', { name: 'Stop belt' }).click();
  await expect(belt).toContainText('Stopped');
  const stopped = (await state(page)).belt;
  expect(stopped % 0.5).toBe(0);
  // The pause menu holds the belt; so does a stopped belt.
  await page.waitForTimeout(200);
  expect((await state(page)).belt).toBe(stopped);
  const step = belt.getByRole('button', { name: 'Step' });
  while ((await state(page)).belt < 3) {
    await step.click();
    await expect(step).toBeEnabled();
  }
  expect((await state(page)).belt).toBe(3);
  await snap(page, 'c11-conveyor.png');
  await stroke(page, [[6, 10.5], [6, 16.5]]);
  expect(await state(page)).toMatchObject({ cuts: 1, pieces: 4 });

  await page.getByRole('button', { name: /Move/ }).click();
  await stroke(page, [[5, 12], [5, 2.5]], 20);
  await stroke(page, [[7, 12], [6, 3.5]], 20);
  await stroke(page, [[5, 15], [7, 4.5]], 20);
  await stroke(page, [[7, 15], [8, 5.5]], 20);
  await expect(solvedDialog(page)).toBeVisible();
});

test('conveyor: the belt holds still while the pause menu is open', async ({ page, errors }) => {
  void errors;
  await openLevel(page, 'c11-gang-saw');
  await expect.poll(async () => (await state(page)).belt).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.waitForTimeout(100);
  const t = (await state(page)).belt;
  await page.waitForTimeout(400);
  expect((await state(page)).belt).toBe(t);
});

test('warp: end cuts spring a quarter turn; pieces slide (no hand rotation) into the step', async ({ page, errors }) => {
  void errors;
  await openLevel(page, 'c12-spring-back');
  await stroke(page, [[8, 11.5], [8, 15.5]]);
  await page.waitForTimeout(500); // spring animation
  await snap(page, 'c12-warp.png');
  await stroke(page, [[4, 11.5], [4, 15.5]]);
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Move/ }).click();
  await stroke(page, [[6, 13.5], [6, 3.5]], 20);
  await stroke(page, [[9.75, 13.5], [4.5, 6]], 20);
  await stroke(page, [[2.25, 13.5], [7.5, 6]], 20);
  await expect(solvedDialog(page)).toBeVisible();
});

test('dovetail: two chisel taps cut sockets; the tails turn and fit the ends', async ({ page, errors }) => {
  void errors;
  await openLevel(page, 'c13-drawer-front');
  await page.getByRole('button', { name: /Chisel/ }).click();
  await tap(page, [5.25, 13]);
  await tap(page, [6.75, 13]);
  expect(await state(page)).toMatchObject({ cuts: 2, pieces: 3 });
  await page.getByRole('button', { name: /Move/ }).click();
  await stroke(page, [[6, 14.5], [6, 5.5]], 20);
  await snap(page, 'c13-dovetail.png');
  // Tail centroids sit 0.267 below the old edge; turn each a quarter, then drag it to its end of the board.
  await tap(page, [5.25, 13.27]);
  await page.getByRole('button', { name: 'Rotate right 90°' }).click();
  await stroke(page, [[5.25, 13.27], [3.733, 5]], 20);
  await tap(page, [6.75, 13.27]);
  await page.getByRole('button', { name: 'Rotate left 90°' }).click();
  await stroke(page, [[6.75, 13.27], [8.267, 5]], 20);
  await expect(solvedDialog(page)).toBeVisible();
});
