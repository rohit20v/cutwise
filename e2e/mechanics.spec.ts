import { test as base, expect, type Page } from '@playwright/test';

/**
 * Workshop Rules track: jigsaw, chisel, glue and flip driven through the real canvas.
 * Board coordinates map to client pixels via the dev-only `window.__cutwise` hook.
 */

type Pt = [number, number];

interface DebugHook {
  engine: {
    level: { id: string };
    pieces: { id: string; transform: { flip?: boolean } }[];
    cuts: number;
    solved: boolean;
    flipPiece(id: string): void;
    tryCut(a: Pt, b: Pt): { ok: boolean };
  };
  renderer: { boardToScreen(p: Pt): Pt };
}
type DebugWindow = Window & { __cutwise?: DebugHook };

const PROGRESS_KEY = 'cutwise.progress.v1';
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

/**
 * Seeds progress. `xp` raises the workshop rank (meta). Workshop levels are seeded as completed
 * so they open from level select regardless of how ProgressManager gates the track.
 */
async function seed(page: Page, xp: number, completeWorkshop: boolean) {
  const done = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1 };
  const levels = completeWorkshop ? Object.fromEntries(WORKSHOP_IDS.map((id) => [id, done])) : {};
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [PROGRESS_KEY, JSON.stringify({ version: 1, levels, settings: { sound: false, haptics: false, cutSnapping: true }, meta: { v: 1, xp } })] as const,
  );
}

/** Level select → the Workshop Rules tab (side tracks show one at a time). */
async function openWorkshopTrack(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'All levels' }).click();
  await page.getByRole('tab', { name: /Workshop Rules/ }).click();
  return page.getByRole('region', { name: 'Workshop Rules' });
}

async function openLevel(page: Page, label: string, id: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'All levels' }).click();
  await page.getByRole('tab', { name: /Workshop Rules/ }).click();
  await page.getByRole('button', { name: new RegExp(`^Level ${label}, `) }).click();
  await page.waitForFunction((lid) => (window as DebugWindow).__cutwise?.engine.level.id === lid, id);
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

const toScreen = (page: Page, p: Pt) => page.evaluate((pt) => (window as DebugWindow).__cutwise!.renderer.boardToScreen(pt), p);

/** Press at the first point, move through the rest, release. */
async function stroke(page: Page, pts: Pt[], steps = 10) {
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
    return { pieces: e.pieces.length, cuts: e.cuts, solved: e.solved, flips: e.pieces.filter((p) => p.transform.flip).length };
  });

test('level select: the Workshop Rules track is locked until workshop rank 3', async ({ page, errors }) => {
  void errors;
  const section = await openWorkshopTrack(page);
  await expect(page.getByRole('tab', { name: /Workshop Rules.*Rank 3.*locked/ })).toBeVisible();
  await expect(section).toContainText('Reach rank 3 in the Workshop');
  const tiles = section.getByRole('button', { name: /^Level W\d+, / });
  await expect(tiles).toHaveCount(WORKSHOP_IDS.length);
  for (let i = 0; i < WORKSHOP_IDS.length; i++) await expect(tiles.nth(i)).toBeDisabled();
});

test('level select: at a high rank the track opens; tools beyond the rank stay locked', async ({ page, errors }) => {
  void errors;
  await seed(page, 160, false); // rank 3: jigsaw yes, chisel (5) and glue (7) no
  const section = await openWorkshopTrack(page);
  await expect(section).not.toContainText('Reach rank 3');
  await expect(section).toContainText('More at rank 5 and 7');
  await expect(section.getByRole('button', { name: 'Level W1, Wave' })).toBeEnabled();
  await expect(section.getByRole('button', { name: /^Level W2, Floorboards, locked$/ })).toBeDisabled();
  await expect(section.getByRole('button', { name: /^Level W10, Tenon, locked, reach rank 5 in the Workshop/ })).toBeDisabled();
});

test('jigsaw: draw a zigzag across the plank, swap the halves, solve', async ({ page, errors }) => {
  void errors;
  await seed(page, 5000, true);
  await openLevel(page, 'W1', 'w-wave');
  await page.getByRole('button', { name: /Jigsaw/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Draw a path all the way across a piece' })).toBeVisible();

  await stroke(page, [[5.6, 12.6], [6.75, 13.75], [5.25, 15.25], [6.4, 16.4]]);
  await expect.poll(async () => (await state(page)).pieces).toBe(2);
  expect((await state(page)).cuts).toBe(1);

  await page.getByRole('button', { name: /Move/ }).click();
  await stroke(page, [[3, 14.5], [7, 4.5]], 20); // left half → right side
  await stroke(page, [[9, 14.5], [5, 4.5]], 20); // right half → left side
  await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible();
  expect((await state(page)).solved).toBe(true);
});

test('chisel: two taps notch the corners into a tenon', async ({ page, errors }) => {
  void errors;
  await seed(page, 5000, true);
  await openLevel(page, 'W10', 'w-tenon');
  await page.getByRole('button', { name: /Chisel/ }).click();
  await tap(page, [4.25, 13]);
  await tap(page, [7.75, 13]);
  await expect.poll(async () => (await state(page)).pieces).toBe(3);
  expect((await state(page)).cuts).toBe(2);

  await page.getByRole('button', { name: /Move/ }).click();
  await stroke(page, [[6, 14.2], [6, 4.2]], 20);
  await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible();
});

test('glue: join two boards, then one saw stroke is one cut', async ({ page, errors }) => {
  void errors;
  await seed(page, 5000, true);
  await openLevel(page, 'W12', 'w-long-board');
  await page.getByRole('button', { name: /Glue/ }).click();
  await tap(page, [4, 14]);
  await expect(page.getByRole('status').filter({ hasText: 'Now tap a piece touching it' })).toBeVisible();
  await tap(page, [8, 14]);
  await expect.poll(async () => (await state(page)).pieces).toBe(1);
  expect((await state(page)).cuts).toBe(0);

  await page.getByRole('button', { name: /Saw/ }).click();
  await stroke(page, [[1, 14], [11, 14]], 16);
  await expect.poll(async () => (await state(page)).pieces).toBe(2);
  expect((await state(page)).cuts).toBe(1);
});

test('flip and knots render: flipping a board through the engine API and undoing it', async ({ page, errors }) => {
  void errors;
  await seed(page, 5000, true);
  await openLevel(page, 'W6', 'w-mirror-image');
  await page.evaluate(() => (window as DebugWindow).__cutwise!.engine.flipPiece('p0'));
  await expect.poll(async () => (await state(page)).flips).toBe(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await state(page)).flips).toBe(0);

  // Knotty plank renders without errors and cuts normally.
  await page.goto('/');
  await openLevel(page, 'W4', 'w-knotty-pine');
  await stroke(page, [[4, 12.5], [4, 15.5]]);
  await expect.poll(async () => (await state(page)).pieces).toBe(2);
});
