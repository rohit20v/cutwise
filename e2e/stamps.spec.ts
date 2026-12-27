import { test as base, expect, type Page } from '@playwright/test';
import { snap } from './shots';

/** Master Craftsman stamps (hidden goal, reveal, earn, tile mark) and the title nameplate. */

type Pt = [number, number];
type Debug = Window & {
  __cutwise?: {
    engine: {
      solved: boolean;
      level: { id: string; solution: ({ type: 'cut'; from: Pt; to: Pt } | { type: 'move'; pick: Pt; anchor: Pt; to: Pt })[] };
      pieces: { id: string; shape: Pt[] }[];
      tryCut(a: Pt, b: Pt): { ok: boolean };
      rotatePiece(id: string, deg: number, snap: number): void;
      commitTransform(id: string, t: { rot: number; tx: number; ty: number }, snap: number): void;
    };
  };
};

const KEY = 'cutwise.progress.v1';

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

async function seed(page: Page, meta: Record<string, unknown> = {}) {
  const save = { version: 1, levels: {}, settings: {}, meta: { v: 1, chips: 0, xp: 0, earned: 0, cleared: [], ...meta } };
  await page.addInitScript(([k, v]) => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, v);
  }, [KEY, JSON.stringify(save)]);
}

async function openFirstCut(page: Page) {
  // A fresh attempt: after Replay the previous (solved) engine is briefly still registered.
  await page.waitForFunction(() => {
    const e = (window as Debug).__cutwise?.engine;
    return e?.level.id === 'first-cut' && !e.solved;
  });
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

/** Plays First Cut's solution through the engine; `turns` first spins the cut piece there and back (two hand turns). */
async function solve(page: Page, turns: boolean) {
  await page.evaluate((spin) => {
    const e = (window as Debug).__cutwise!.engine;
    const [cut, move] = e.level.solution;
    if (cut.type !== 'cut' || move.type !== 'move') throw new Error('unexpected solution shape');
    if (!e.tryCut(cut.from, cut.to).ok) throw new Error('cut rejected');
    const piece = e.pieces.find((p) => p.shape.some(([x]) => x <= move.pick[0] + 1e-6) && p.shape.some(([x]) => x >= move.pick[0] - 1e-6))!;
    if (spin) {
      e.rotatePiece(piece.id, 90, 0.4);
      e.rotatePiece(piece.id, -90, 0.4);
    }
    e.commitTransform(piece.id, { rot: 0, tx: move.to[0] - move.anchor[0], ty: move.to[1] - move.anchor[1] }, 0);
  }, turns);
}

test('hidden goal, revealed after the first clear, earned on a replay, marked on the tile', async ({ page, errors }) => {
  void errors;
  await seed(page);
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await openFirstCut(page);

  const chip = page.getByTestId('stamp-chip');
  await expect(chip).toContainText('Stamp ?');
  await expect(chip).toContainText('hidden until you finish this level');
  await snap(page, `stamps-hidden-${test.info().project.name}.png`);

  await solve(page, true); // two hand turns: misses "No rotations"
  const sheet = page.getByRole('dialog', { name: 'Level complete' });
  await expect(sheet).toBeVisible();
  const goal = sheet.getByTestId('stamp-goal');
  await expect(goal).toHaveText(/Stamp goal: No rotations — try it/);
  await snap(sheet, `stamps-reveal-${test.info().project.name}.png`);
  const first = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).meta, KEY);
  expect(first.stamps ?? []).toEqual([]);

  await sheet.getByRole('button', { name: 'Replay' }).click();
  await openFirstCut(page);
  await expect(page.getByTestId('stamp-chip')).toContainText('No rotations');
  await snap(page, `stamps-goal-hud-${test.info().project.name}.png`);

  await solve(page, false);
  const again = page.getByRole('dialog', { name: 'Level complete' });
  await expect(again).toBeVisible();
  const moments = again.getByRole('list', { name: 'Milestones' });
  await expect(moments).toContainText('Stamp earned · No rotations');
  await expect(moments).toContainText('+10 chips');
  await snap(again, `stamps-earned-${test.info().project.name}.png`);
  const after = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).meta, KEY);
  expect(after.stamps).toEqual(['first-cut']);

  // Level select marks the tile with icon + text and says so in its name.
  await again.getByRole('button', { name: 'All levels' }).click();
  const tile = page.getByRole('button', { name: /^Level 1, First Cut.*Master Craftsman stamp earned/ });
  await expect(tile).toBeVisible();
  await expect(tile.locator('.level-tile__stamp')).toBeVisible();
  await snap(page, `stamps-level-select-${test.info().project.name}.png`);
});

test('titles: locked ones say how to earn them; the equipped one is the nameplate on Home', async ({ page, errors }) => {
  void errors;
  await seed(page, { xp: 150, achievements: { 'chapter-nightshift': '2026-01-02' } });
  await page.goto('/');
  await expect(page.locator('.home__nameplate')).toHaveCount(0);

  await page.getByRole('button', { name: /^Workshop$/ }).first().click();
  await page.getByRole('tab', { name: 'Rank' }).click();
  const owl = page.getByRole('button', { name: /^Night Owl/ });
  const locked = page.getByRole('button', { name: /^Dovetail Demon/ });
  await expect(locked).toHaveAttribute('aria-disabled', 'true');
  await expect(locked).toContainText('Locked: Finish the Dovetail Dojo chapter.');
  await locked.click({ force: true }); // aria-disabled: Playwright would otherwise wait for it to enable
  await expect(page.getByRole('status').filter({ hasText: /^Nameplate:/ })).toHaveCount(0);

  await owl.click();
  await expect(owl).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('status').filter({ hasText: /^Nameplate: Night Owl$/ })).toBeVisible();
  await snap(page, `titles-picker-${test.info().project.name}.png`);

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('.home__nameplate')).toHaveText('Night Owl');
  await snap(page, `titles-home-${test.info().project.name}.png`);

  // Survives a reload, and tapping the equipped title again removes it.
  await page.reload();
  await expect(page.locator('.home__nameplate')).toHaveText('Night Owl');
  await page.getByRole('button', { name: /^Workshop: / }).click();
  await page.getByRole('tab', { name: 'Rank' }).click();
  await page.getByRole('button', { name: /^Night Owl/ }).click();
  await expect(page.getByRole('status').filter({ hasText: /^No title on your nameplate/ })).toBeVisible();
});
