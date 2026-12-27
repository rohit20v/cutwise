import { test as base, expect, type Page } from '@playwright/test';
import { snap } from './shots';

/**
 * Modes: commissions, time attack and rush. Puzzles are generated, so tests solve them by
 * replaying `level.solution` through the real engine via the dev-only `window.__cutwise` hook.
 */

type Pt = [number, number];
type Step = { type: 'cut'; from: Pt; to: Pt } | { type: 'move'; pick: Pt; rotate?: number; anchor: Pt; to: Pt };
interface Hook {
  engine: {
    level: { id: string; solution: Step[] };
    pieces: { id: string; shape: Pt[] }[];
    solved: boolean;
    tryCut(a: Pt, b: Pt): { ok: boolean };
    commitTransform(id: string, t: { rot: number; tx: number; ty: number }, snap: number): void;
  };
}
type W = Window & { __cutwise?: Hook };

const MODES_KEY = 'cutwise.modes.v1';

const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/WebGL|GPU stall|GL Driver|swiftshader/i.test(m.text())) errors.push(`console.error: ${m.text()}`);
    });
    await use(errors);
    expect(errors, 'no console or page errors').toEqual([]);
  },
});

async function engineReady(page: Page) {
  await page.waitForFunction(() => !!(window as W).__cutwise?.engine);
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

/** Plays the level's authored solution through the engine (same rules as pointer input). */
/** Seconds shown on the HUD clock. */
async function secs(page: Page) {
  const [m, s] = (await page.getByTestId('clock').innerText()).split(':').map(Number);
  return m * 60 + s;
}

async function solve(page: Page) {
  await page.evaluate(() => {
    const e = (window as W).__cutwise!.engine;
    const inside = (p: Pt, poly: Pt[]) => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i];
        const [xj, yj] = poly[j];
        if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    for (const s of e.level.solution) {
      if (s.type === 'cut') {
        if (!e.tryCut(s.from, s.to).ok) throw new Error('cut rejected');
      } else {
        const piece = e.pieces.find((p) => inside(s.pick, p.shape))!;
        const rot = (((s.rotate ?? 0) % 360) + 360) % 360;
        const r = (rot * Math.PI) / 180;
        const c = Math.round(Math.cos(r));
        const sn = Math.round(Math.sin(r));
        e.commitTransform(piece.id, { rot, tx: s.to[0] - (s.anchor[0] * c - s.anchor[1] * sn), ty: s.to[1] - (s.anchor[0] * sn + s.anchor[1] * c) }, 0);
      }
    }
  });
}

test('commission: open from home, solve through the engine, order is replaced', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: 'Commissions' }).click();
  await expect(page.getByRole('heading', { name: 'Order board' })).toBeVisible();
  const orders = page.locator('section[aria-labelledby="board-h"] .orders').getByRole('button');
  await expect(orders).toHaveCount(3);
  const before = await orders.allTextContents();

  await snap(page, 'modes-hub.png');
  await orders.first().click();
  await engineReady(page);
  await expect(page.getByTestId('cuts')).toBeVisible();
  await snap(page, 'modes-commission.png');
  await solve(page);

  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('score')).not.toHaveText('');
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), MODES_KEY))!);
  expect(saved.commissions.done).toBe(1);
  expect(saved.commissions.board).toHaveLength(3);

  // Exit now returns straight to the Commissions hub.
  await dialog.getByRole('button', { name: 'Commissions' }).click();
  await expect(orders).toHaveCount(3);
  const after = await orders.allTextContents();
  expect(after).not.toEqual(before);
});

test('time attack: starts at three minutes, clock runs, hints are off', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: 'Commissions' }).click();
  await page.getByRole('button', { name: /Time attack/ }).click();
  await engineReady(page);
  expect(await secs(page)).toBeGreaterThan(170);
  await expect(page.getByRole('button', { name: 'Hint' })).toBeHidden();
  await expect.poll(() => secs(page)).toBeLessThan(180);
});

test('time attack: solving counts, time is up with result and saved best', async ({ page, errors }) => {
  void errors;
  await page.addInitScript(() => ((window as unknown as { __cutwiseLimitMs: number }).__cutwiseLimitMs = 20_000));
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: 'Commissions' }).click();
  await page.getByRole('button', { name: /Time attack/ }).click();
  await engineReady(page);
  await solve(page);
  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Next puzzle' }).click();
  await engineReady(page);
  await expect(page.getByTestId('run-count')).toContainText('1');

  await page.clock.runFor(25_000);
  const over = page.getByRole('alertdialog', { name: 'Time’s up' });
  await expect(over).toBeVisible();
  await expect(over.getByTestId('run-score')).toHaveText('1');
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), MODES_KEY))!);
  expect(saved.timeAttackBest).toBe(1);
  await snap(page, 'modes-timesup.png');
  await over.getByRole('button', { name: 'Play again' }).click();
  await engineReady(page);
  await expect(page.getByTestId('run-count')).toContainText('0');
});

test('rush: each solve adds time and extends the streak', async ({ page, errors }) => {
  void errors;
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: 'Commissions' }).click();
  await page.getByRole('button', { name: /Rush/ }).click();
  await engineReady(page);
  expect(await secs(page)).toBeGreaterThan(50);
  const beforeSolve = await secs(page);
  await solve(page);
  await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible();
  await page.getByRole('button', { name: 'Next cut' }).click();
  await engineReady(page);
  expect(await secs(page)).toBeGreaterThan(beforeSolve);
  await expect(page.getByTestId('run-count')).toContainText('1');
});

test('relaxed timing: switch persists and removes the limit', async ({ page, errors }) => {
  void errors;
  await page.addInitScript(() => ((window as unknown as { __cutwiseLimitMs: number }).__cutwiseLimitMs = 5_000));
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: 'Commissions' }).click();
  const sw = page.getByRole('switch', { name: 'Relaxed timing' });
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), MODES_KEY))!).relaxed).toBe(true);
  await page.getByRole('button', { name: /Time attack/ }).click();
  await engineReady(page);
  await expect(page.getByRole('timer', { name: 'Time played' })).toBeVisible();
  await page.clock.runFor(10_000);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByTestId('clock')).not.toHaveText('0:00');
});

const progressChips = async (page: Page) =>
  (JSON.parse((await page.evaluate(() => localStorage.getItem('cutwise.progress.v1')))!) as { meta: { chips: number } }).meta.chips;

test('zen: solving counts a piece, pays 2 chips once and offers the next plank', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: 'Commissions' }).click();
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible();
  await snap(page, 'modes-hub-new.png');
  await page.getByRole('button', { name: /^Zen/ }).click();
  await engineReady(page);
  await expect(page.getByTestId('zen-count')).toContainText('0 planks finished');
  await expect(page.getByTestId('clock')).toHaveCount(0);
  await snap(page, 'modes-zen.png');
  await solve(page);
  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('zen-count')).toContainText('1 plank finished');
  expect(await progressChips(page)).toBe(2);
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), MODES_KEY))!);
  expect(saved.zen.made).toBe(1);
  await snap(page, 'modes-zen-done.png');
  await dialog.getByRole('button', { name: 'Next plank' }).click();
  await engineReady(page);
  await expect(page.getByTestId('zen-count')).toContainText('1 plank finished');
});

test('weekly boss plank: clear pays once, best and hall of fame show on the hub', async ({ page, errors }) => {
  void errors;
  await page.addInitScript((k) => {
    if (!localStorage.getItem(k)) {
      localStorage.setItem(k, JSON.stringify({ weekly: [{ week: 202651, stars: 3, cuts: 4, score: 1000, paid: 3 }, { week: 202650, stars: 2, cuts: 5, score: 880, paid: 1 }, { week: 202649, stars: 1, cuts: 7, score: 700, paid: 1 }] }));
    }
  }, MODES_KEY);
  await page.goto('/');
  await page.getByRole('button', { name: 'Commissions' }).click();
  await expect(page.getByRole('heading', { name: 'Hall of fame' })).toBeVisible();
  await expect(page.locator('.hall__row')).toHaveCount(3);
  await page.getByRole('button', { name: /Weekly boss plank/ }).click();
  await engineReady(page);
  await snap(page, 'modes-weekly.png');
  await solve(page);
  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog).toBeVisible();
  const first = await progressChips(page);
  expect(first).toBeGreaterThanOrEqual(20);
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), MODES_KEY))!);
  expect(saved.weekly[0].paid & 1).toBe(1);
  await dialog.getByRole('button', { name: 'Modes' }).click();
  await expect(page.getByText(/Best ★/)).toBeVisible();
  await snap(page, 'modes-weekly-hub.png');
  // Replaying the same plank pays no second clear bonus.
  await page.getByRole('button', { name: /Weekly boss plank/ }).click();
  await engineReady(page);
  await solve(page);
  await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible();
  expect(await progressChips(page)).toBe(first);
});

test('speed cut: planks follow each other without a sheet, score counts, time-up saves the best and pays', async ({ page, errors }) => {
  void errors;
  await page.addInitScript(() => ((window as unknown as { __cutwiseLimitMs: number }).__cutwiseLimitMs = 20_000));
  // Note when the board's renderer is ready (the dev hook is assigned at that moment).
  await page.addInitScript(() => {
    let hook: unknown;
    Object.defineProperty(window, '__cutwise', {
      configurable: true,
      get: () => hook,
      set(v) {
        (window as unknown as { __readyAt?: number }).__readyAt ??= performance.now();
        hook = v;
      },
    });
  });
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: 'Commissions' }).click();
  const card = page.getByRole('button', { name: /Speed cut/ });
  await expect(card).toContainText('No record yet');
  await snap(page, 'speed-hub.png');
  await card.click();
  await engineReady(page);
  // The target shows in full for a second counted from when the board is up (and the wipe is over), then
  // fades, though not too far. Timed in page time: the installed clock also runs in real time.
  type R = { targetAlpha: number; setTargetAlpha(a: number): void };
  const readyAt = await page.evaluate(() => {
    const w = window as unknown as { __cutwise: { renderer: R }; __fadeAt: number; __readyAt: number };
    const r = w.__cutwise.renderer;
    const set = r.setTargetAlpha.bind(r);
    w.__fadeAt = 0;
    r.setTargetAlpha = (a) => {
      if (a < 1) w.__fadeAt ||= performance.now();
      set(a);
    };
    return w.__readyAt;
  });
  const targetAlpha = () => page.evaluate(() => (window as unknown as { __cutwise: { renderer: R } }).__cutwise.renderer.targetAlpha);
  expect(await targetAlpha()).toBe(1);
  await page.clock.runFor(1600);
  expect(await targetAlpha()).toBeCloseTo(0.45);
  expect((await page.evaluate(() => (window as unknown as { __fadeAt: number }).__fadeAt)) - readyAt).toBeGreaterThanOrEqual(1000);
  await expect(page.getByTestId('run-count')).toContainText('Score 0');
  await expect(page.getByRole('button', { name: 'Hint' })).toBeHidden();
  const first = await page.evaluate(() => (window as W).__cutwise!.engine.level.id);
  await solve(page);
  // While the next plank slides in there is nothing to skip.
  await expect(page.getByRole('button', { name: /^Skip/ })).toBeDisabled();
  await page.clock.runFor(700);
  await engineReady(page);
  // No completion sheet; a new plank is on the bench and the score moved.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => (window as W).__cutwise!.engine.level.id)).not.toBe(first);
  await expect(page.getByTestId('run-count')).toContainText(/Score [12]/);
  await snap(page, 'speed-run.png');
  await solve(page);
  await page.clock.runFor(700);
  await engineReady(page);
  await page.clock.runFor(25_000);
  const over = page.getByRole('alertdialog', { name: 'Time’s up' });
  await expect(over).toBeVisible();
  const score = Number(await over.getByTestId('run-score').innerText());
  expect(score).toBeGreaterThanOrEqual(2);
  await expect(over.getByTestId('run-best')).toHaveText('New best');
  await expect(over.getByTestId('run-paid')).toHaveText('+2 wood chips');
  await expect(over.getByText(/Second Chance|seconds · /)).toHaveCount(0);
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), MODES_KEY))!);
  expect(saved.speedBest).toEqual({ score, solved: 2 });
  expect(await progressChips(page)).toBe(2);
  await snap(page, 'speed-timesup.png');
  await over.getByRole('button', { name: 'Modes' }).click();
  await expect(page.getByRole('button', { name: /Speed cut/ })).toContainText(`Best ${score}`);
});

test('speed cut: relaxed timing counts up and sets no record', async ({ page, errors }) => {
  void errors;
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: 'Commissions' }).click();
  await page.getByRole('switch', { name: 'Relaxed timing' }).click();
  await page.getByRole('button', { name: /Speed cut/ }).click();
  await engineReady(page);
  await expect(page.getByRole('timer', { name: 'Time played' })).toBeVisible();
  // No clock pressure, no memory test: the target never fades.
  await page.clock.runFor(3000);
  expect(await page.evaluate(() => (window as unknown as { __cutwise: { renderer: { targetAlpha: number } } }).__cutwise.renderer.targetAlpha)).toBe(1);
  await solve(page);
  await page.clock.runFor(70_000);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), MODES_KEY))!);
  expect(saved.speedBest.score).toBe(0);
  // No limit, so the player ends the run: same summary, no record, no chips.
  await page.getByRole('button', { name: 'Finish run' }).click();
  const over = page.getByRole('alertdialog', { name: 'Run finished' });
  await expect(over).toBeVisible();
  await expect(over.getByText('Relaxed runs set no record and pay no chips.')).toBeVisible();
  await expect(over.getByTestId('run-paid')).toHaveCount(0);
  expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), MODES_KEY))!).speedBest.score).toBe(0);
});
