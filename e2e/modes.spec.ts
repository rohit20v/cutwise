import { test as base, expect, type Page } from '@playwright/test';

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
  const orders = page.locator('.orders').first().getByRole('button');
  await expect(orders).toHaveCount(3);
  const before = await orders.allTextContents();

  await page.screenshot({ path: '/tmp/modes/hub.png' });
  await orders.first().click();
  await engineReady(page);
  await expect(page.getByTestId('cuts')).toBeVisible();
  await page.screenshot({ path: '/tmp/modes/commission.png' });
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
  await page.screenshot({ path: '/tmp/modes/timesup.png' });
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
