import { test as base, expect, type Page } from '@playwright/test';

/** Level editor: draw with the keyboard, playtest, verify, and play from My levels. */

interface DebugEngine {
  level: { id: string };
  pieces: { id: string; shape: [number, number][] }[];
  solved: boolean;
  tryCut(a: [number, number], b: [number, number]): unknown;
  commitTransform(id: string, t: { rot: number; tx: number; ty: number }, snap: number, o: { snapRotation: boolean }): void;
}
type DebugWindow = Window & { __cutwise?: { engine: DebugEngine } };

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

const press = async (page: Page, key: string, n: number) => {
  for (let i = 0; i < n; i++) await page.keyboard.press(key);
};

/** Cut the 6x2 plank in half and move the left half onto the 3x2 target, like a player would. */
async function solve(page: Page, name: string) {
  await page.waitForFunction(() => !!(window as DebugWindow).__cutwise?.engine.level.id.startsWith('custom-'));
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  await page.evaluate(() => {
    const e = (window as DebugWindow).__cutwise!.engine;
    e.tryCut([6, 11], [6, 15]);
    const left = e.pieces.find((p) => p.shape.every((q) => q[0] <= 6))!;
    e.commitTransform(left.id, { rot: 0, tx: 1.5, ty: -9 }, 0, { snapRotation: false });
  });
  await expect(page.getByRole('dialog')).toBeVisible();
  void name;
}

test('draw with the keyboard, playtest, verify, then play from My levels', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name: 'Create' })).toBeVisible();

  const board = page.locator('svg.board');
  await board.focus();
  // Plank layer, rectangle tool: cursor starts at (6,13). Corners (3,12) and (9,14).
  await press(page, 'ArrowLeft', 6);
  await press(page, 'ArrowUp', 2);
  await page.keyboard.press('Enter');
  await press(page, 'ArrowRight', 12);
  await press(page, 'ArrowDown', 4);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Plank is not closed')).toHaveCount(0);

  // Target layer: cursor starts at (6,5). Corners (4.5,3) and (7.5,5).
  await page.getByRole('button', { name: 'Target', exact: true }).click();
  // The cursor resets in an effect after the layer switch; keys sent before that would move the old cursor.
  await expect(board).toHaveAttribute('aria-label', /target layer.*Cursor at 6, 5/);
  await board.focus();
  await press(page, 'ArrowLeft', 3);
  await press(page, 'ArrowUp', 4);
  await page.keyboard.press('Enter');
  await press(page, 'ArrowRight', 6);
  await press(page, 'ArrowDown', 4);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Ready: plank area 12, target area 6')).toBeVisible();

  await page.getByLabel('Name').fill('E2E level');
  await expect(page.getByText('Not verified.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Share/ })).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('button', { name: /^Share/ })).toContainText('Coming soon');

  await page.getByRole('button', { name: 'Playtest' }).click();
  await solve(page, 'E2E level');
  await page.getByRole('dialog').getByRole('button', { name: 'Back to editor' }).click();

  await expect(page.getByRole('heading', { name: 'Create' })).toBeVisible();
  await expect(page.getByText('Verified', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveValue('E2E level');

  await page.getByRole('button', { name: 'My levels' }).click();
  const card = page.getByRole('listitem', { name: 'E2E level' });
  await expect(card.getByText('Verified')).toBeVisible();
  await card.getByRole('button', { name: 'Play E2E level' }).click();
  await solve(page, 'E2E level');
  await expect(page.getByText(/\d{3,4}/).first()).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'My levels' }).click();
  await expect(page.getByRole('listitem', { name: 'E2E level' }).getByText(/^Best \d+/)).toBeVisible();

  // Storage is under its own key and holds the verified solution.
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('cutwise.custom.v1')!));
  expect(stored.levels[0]).toMatchObject({ name: 'E2E level', verified: true, parCuts: 1 });

  // Duplicate, then delete the copy with a confirmation.
  await page.getByRole('button', { name: 'Duplicate E2E level', exact: true }).click();
  await expect(page.getByRole('listitem', { name: 'E2E level copy' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Duplicate E2E level', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Delete E2E level copy' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('listitem', { name: 'E2E level copy' })).toHaveCount(0);
  // Focus lands on the neighbouring item, not on <body>.
  await expect(page.getByRole('listitem', { name: 'E2E level' }).getByRole('button').first()).toBeFocused();
});

test('invalid shapes are reported live and block the playtest', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.getByRole('button', { name: 'Polygon', exact: true }).click();
  const board = page.locator('svg.board');
  await board.focus();
  // A bow-tie: (6,13) -> (8,15) -> (8,13) -> (6,15), then close on the first corner.
  await page.keyboard.press('Enter');
  await press(page, 'ArrowRight', 4);
  await press(page, 'ArrowDown', 4);
  await page.keyboard.press('Enter');
  await press(page, 'ArrowUp', 4);
  await page.keyboard.press('Enter');
  await press(page, 'ArrowLeft', 4);
  await press(page, 'ArrowDown', 4);
  await page.keyboard.press('Enter');
  await press(page, 'ArrowUp', 4);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Plank crosses itself')).toBeVisible();
  const playtest = page.getByRole('button', { name: 'Playtest' });
  await expect(playtest).toHaveAttribute('aria-disabled', 'true');
  await playtest.click({ force: true });
  await expect(page.getByRole('heading', { name: 'Create' })).toBeVisible();
  await board.focus();
  // Delete removes a corner (cursor sits on corner 1).
  await page.keyboard.press('Delete');
  await expect(page.getByText('Plank crosses itself')).toHaveCount(0);
});

test('corrupt saved data does not break the editor', async ({ page, errors }) => {
  void errors;
  await page.addInitScript(() => localStorage.setItem('cutwise.custom.v1', '{"v":1,"levels":[{"id":"x","plank":"no"},null,7]}'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.getByRole('button', { name: 'My levels' }).click();
  await expect(page.getByText(/Nothing here yet/)).toBeVisible();
});
