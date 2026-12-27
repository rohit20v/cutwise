import { test as base, expect, type Page } from '@playwright/test';

/**
 * End-to-end tests driving the real PixiJS canvas with real pointer input.
 *
 * Board coordinates are converted to client pixels through the dev-only debug hook
 * `window.__cutwise.renderer.boardToScreen`, so tests stay resolution-independent.
 */

type Pt = [number, number];

interface DebugPiece {
  id: string;
  shape: Pt[];
  transform: { rot: number; tx: number; ty: number };
}
interface DebugHook {
  engine: {
    level: { id: string };
    pieces: DebugPiece[];
    cuts: number;
    solved: boolean;
    selectedId: string | null;
    tool: string;
  };
  renderer: { boardToScreen(p: Pt): Pt };
}
type DebugWindow = Window & { __cutwise?: DebugHook };

const PROGRESS_KEY = 'cutwise.progress.v1';

/** Console/page errors are collected for every test and asserted empty at the end. */
const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      // Benign GPU/WebGL driver noise in headless Chromium.
      if (/WebGL|GPU stall|GL Driver|swiftshader/i.test(text)) return;
      errors.push(`console.error: ${text}`);
    });
    await use(errors);
    expect(errors, 'no console or page errors').toEqual([]);
  },
});

// ------------------------------------------------------------------ helpers

async function waitForLevel(page: Page, levelId: string) {
  await page.waitForFunction((id) => (window as DebugWindow).__cutwise?.engine.level.id === id, levelId);
  // Give Pixi a couple of frames to lay out the board before reading coordinates.
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

async function toScreen(page: Page, p: Pt): Promise<Pt> {
  return page.evaluate((pt) => (window as DebugWindow).__cutwise!.renderer.boardToScreen(pt), p);
}

async function drag(page: Page, from: Pt, to: Pt, steps = 12) {
  const a = await toScreen(page, from);
  const b = await toScreen(page, to);
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  await page.mouse.move(b[0], b[1], { steps });
  await page.mouse.up();
}

async function tap(page: Page, p: Pt) {
  const s = await toScreen(page, p);
  await page.mouse.click(s[0], s[1]);
}

const engineState = (page: Page) =>
  page.evaluate(() => {
    const e = (window as DebugWindow).__cutwise!.engine;
    return {
      pieces: e.pieces.map((p) => ({ id: p.id, transform: { ...p.transform } })),
      cuts: e.cuts,
      solved: e.solved,
      selectedId: e.selectedId,
      tool: e.tool,
    };
  });

const pieceCount = (page: Page) => page.evaluate(() => (window as DebugWindow).__cutwise!.engine.pieces.length);

const done = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1 };

// ------------------------------------------------------------------ tests

test('home renders wordmark and Start; level select shows every level, only level 1 unlocked', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await expect(page.getByLabel('CUTWISE', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Start/ })).toBeVisible();

  await page.getByRole('button', { name: 'All levels' }).click();
  await expect(page.getByRole('heading', { name: 'Levels', level: 1 })).toBeVisible(); // route changes are not instant
  const tiles = page.getByRole('button', { name: /^Level \d+, / });
  const total = await tiles.count();
  expect(total).toBeGreaterThanOrEqual(18);
  await expect(page.getByRole('button', { name: 'Level 1, First Cut' })).toBeEnabled();
  for (let i = 1; i < total; i++) await expect(tiles.nth(i)).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Level \d+, .*locked$/ })).toHaveCount(total - 1);
});

test('level 1: cut, move onto target, score, and progress persists across reload', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await waitForLevel(page, 'first-cut');
  await expect(page.getByRole('button', { name: /Saw/ })).toHaveAttribute('aria-pressed', 'true');

  // Real saw stroke straight down the middle of the plank (x = 6).
  await drag(page, [6, 12], [6, 16]);
  await expect.poll(() => pieceCount(page)).toBe(2);
  await expect(page.getByTestId('cuts')).toContainText(/Cuts\s*1\s*\/\s*par 1/);

  await page.getByRole('button', { name: /Move/ }).click();
  await expect(page.getByRole('button', { name: /Move/ })).toHaveAttribute('aria-pressed', 'true');

  // Left half: top-left corner (3,13) → target corner (4.5,4): offset (+1.5, −9).
  await drag(page, [4.5, 14], [6, 5], 20);

  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog).toBeVisible();
  expect((await engineState(page)).solved).toBe(true);
  // scoring.ts: 500 + 300·min(1, par/cuts) + 200·(used/plank) = 500 + 300 + 200·(6/12) = 900.
  await expect(dialog.getByTestId('score')).toHaveText('900');
  await expect(dialog.getByRole('button', { name: 'Next level' })).toBeVisible();

  const saved = await page.evaluate((k) => localStorage.getItem(k), PROGRESS_KEY);
  expect(JSON.parse(saved!).levels['first-cut']).toMatchObject({ completed: true, bestScore: 900, stars: 3 });

  await page.reload();
  await expect(page.getByRole('button', { name: /^Continue/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('Level 2');
  await page.getByRole('button', { name: 'All levels' }).click();
  await expect(page.getByRole('button', { name: /^Level 1, First Cut, 3 stars(, Master Craftsman stamp earned)?$/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Level 2, Stack' })).toBeEnabled();
  await expect(page.getByRole('button', { name: /^Level 3, Turn, locked$/ })).toBeDisabled();
});

test('a stroke that does not cross the plank is rejected with a toast', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await waitForLevel(page, 'first-cut');

  // Horizontal stroke fully inside the plank (x 3..9, y 13..15): long enough, never exits.
  await drag(page, [4.5, 14], [7.5, 14]);
  await expect(page.getByRole('status').filter({ hasText: 'Saw all the way across' })).toBeVisible();
  expect(await pieceCount(page)).toBe(1);
  await expect(page.getByTestId('cuts')).toContainText(/Cuts\s*0/);
});

test('undo after a cut restores the single plank', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await waitForLevel(page, 'first-cut');

  await drag(page, [6, 12], [6, 16]);
  await expect.poll(() => pieceCount(page)).toBe(2);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => pieceCount(page)).toBe(1);
  await expect(page.getByTestId('cuts')).toContainText(/Cuts\s*0/);
  await expect(page.getByRole('button', { name: 'Redo' })).toBeEnabled();
});

test('level 3: select a piece in Move mode and rotate it 90° with the dock button', async ({ page, errors }) => {
  void errors;
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [
      PROGRESS_KEY,
      JSON.stringify({
        version: 1,
        levels: { 'first-cut': done, stack: done },
        settings: { sound: true, haptics: true, cutSnapping: true },
      }),
    ] as const,
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'All levels' }).click();
  await page.getByRole('button', { name: 'Level 3, Turn' }).click();
  await waitForLevel(page, 'turn');

  // Plank x 2..10, y 14..16. Cut off the 2×2 square at x = 8.
  await drag(page, [8, 13], [8, 17]);
  await expect.poll(() => pieceCount(page)).toBe(2);

  await page.getByRole('button', { name: /Move/ }).click();
  await tap(page, [4, 15]); // the long piece
  await expect.poll(async () => (await engineState(page)).selectedId).not.toBeNull();

  const rotate = page.getByRole('button', { name: 'Rotate right 90°' });
  await expect(rotate).toBeVisible();
  await rotate.click();

  await expect
    .poll(async () => {
      const s = await engineState(page);
      return s.pieces.find((p) => p.id === s.selectedId)?.transform.rot;
    })
    .toBe(90);
});

test('touch: a real touch swipe saws the plank (mobile only)', async ({ page, errors, browserName }, testInfo) => {
  void errors;
  test.skip(testInfo.project.name !== 'mobile' || browserName !== 'chromium', 'touch via CDP on mobile Chromium only');
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await waitForLevel(page, 'first-cut');

  const a = await toScreen(page, [6, 12]);
  const b = await toScreen(page, [6, 16]);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: Pt) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1 }] : [] });

  await touch('touchStart', a);
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await touch('touchMove', [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  await touch('touchEnd');

  await expect.poll(() => pieceCount(page)).toBe(2);
  await expect(page.getByTestId('cuts')).toContainText(/Cuts\s*1/);
});

test('settings page: volume sliders and mute persist', async ({ page, errors }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  const master = page.getByRole('slider', { name: 'Master volume' });
  await expect(master).toBeVisible();
  await master.fill('35');
  await page.getByRole('switch', { name: 'Sound' }).first().click();
  await expect(master).toBeDisabled();
  // Leaving the page flushes the debounced save.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(400);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cutwise.progress.v1')!).settings);
  expect(saved.masterVolume).toBeCloseTo(0.35);
  expect(saved.sound).toBe(false);
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('slider', { name: 'Master volume' })).toHaveValue('35');
  expect(errors).toEqual([]);
});

test('music mute button is on every page and persists', async ({ page, errors }) => {
  await page.goto('/');
  const toggle = page.locator('.music-toggle');
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-label', 'Mute music');
  await page.getByRole('button', { name: 'All levels' }).click();
  await expect(toggle).toBeVisible();
  await page.getByRole('button', { name: 'Level 1, First Cut' }).click();
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-label', 'Play music');
  // The button must not cover the in-game pause button.
  const a = await toggle.boundingBox();
  const b = await page.getByRole('button', { name: 'Pause' }).boundingBox();
  expect(a && b && (a.x >= b.x + b.width || a.x + a.width <= b.x)).toBe(true);
  await page.reload();
  await expect(page.locator('.music-toggle')).toHaveAttribute('aria-label', 'Play music');
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('.music-toggle')).toBeVisible();
  expect(errors).toEqual([]);
});

// ------------------------------------------------------------------ accessibility

/** Level 1 solved with real input: cut down the middle, then slide the left half up onto the outline. */
async function solveLevelOne(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await waitForLevel(page, 'first-cut');
  await drag(page, [6, 12], [6, 16]);
  await expect.poll(() => pieceCount(page)).toBe(2);
  await page.getByRole('button', { name: /Move/ }).click();
  await drag(page, [4.5, 14], [6, 5], 20);
}

test('a11y: completion dialog takes focus, traps Tab, inerts the background and announces the result', async ({ page, errors }) => {
  void errors;
  await solveLevelOne(page);
  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog.getByRole('button', { name: 'Next level' })).toBeFocused();
  await expect(page.locator('nav.toolbar')).toHaveAttribute('inert', '');
  await expect(page.getByTestId('live-region')).toContainText(/Level solved\. Score 900, 3 stars/);

  const inside = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    expect(await inside()).toBe(true);
  }
  await page.keyboard.press('Shift+Tab');
  expect(await inside()).toBe(true);
  // Escape is ignored: the level is solved and there is nothing to dismiss back to.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
});

test('a11y: Escape closes the pause sheet and focus returns to the Pause button', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await waitForLevel(page, 'first-cut');
  const pause = page.getByRole('button', { name: 'Pause' });
  await pause.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Paused' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Resume' })).toBeFocused();
  await expect(page.locator('nav.toolbar')).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(pause).toBeFocused();
  await expect(page.locator('nav.toolbar')).not.toHaveAttribute('inert', '');
});

test('a11y: reset confirmation moves focus to Cancel, Escape cancels and returns focus', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  const reset = page.getByRole('button', { name: 'Reset progress' });
  await reset.click();
  const alert = page.getByRole('alertdialog');
  await expect(alert.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(alert).toBeHidden();
  await expect(reset).toBeFocused();
});

test('a11y: keyboard moves a selected piece (] selects, arrows nudge, Shift = fine)', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await waitForLevel(page, 'first-cut');
  await drag(page, [6, 12], [6, 16]);
  await expect.poll(() => pieceCount(page)).toBe(2);
  await page.getByRole('button', { name: /Move/ }).click();
  // Return keyboard focus to the page body so shortcuts apply.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  await page.keyboard.press(']');
  await expect.poll(async () => (await engineState(page)).selectedId).not.toBeNull();
  await expect(page.getByTestId('live-region')).toContainText(/Piece \d of 2/);

  const pos = async () => {
    const s = await engineState(page);
    return s.pieces.find((p) => p.id === s.selectedId)!.transform;
  };
  const before = await pos();
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await pos()).tx - before.tx).toBeGreaterThan(0.2);
  expect((await pos()).tx - before.tx).toBeLessThan(0.8);

  const mid = await pos();
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await pos()).ty - mid.ty).toBeGreaterThan(0.2);

  const fine = await pos();
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(async () => fine.tx - (await pos()).tx).toBeGreaterThan(0.05);
  expect(fine.tx - (await pos()).tx).toBeLessThan(0.2);
});

test('a11y: assisted cutting saws along the hint line without dragging', async ({ page, errors }) => {
  void errors;
  await page.addInitScript(() => localStorage.setItem('cutwise.a11y.assistedCutting', '1'));
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await waitForLevel(page, 'first-cut');
  await expect(page.getByRole('button', { name: 'Saw along hint line' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Hint' }).click();
  await page.getByRole('button', { name: 'Show cut' }).click();
  await page.getByRole('button', { name: 'Saw along hint line' }).click();
  await expect.poll(() => pieceCount(page)).toBe(2);
  await expect(page.getByTestId('live-region')).toContainText('Cut 1 of par 1, 2 pieces');
});

test('a11y: rejected cuts and checks are announced once through the live region, not the toast', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await waitForLevel(page, 'first-cut');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('live-region')).toContainText(/\S/);
  await expect(page.locator('.toast')).toHaveAttribute('aria-hidden', 'true');
});

test('a11y: text tokens meet WCAG AA contrast on the surfaces they sit on', async ({ page, errors }) => {
  void errors;
  await page.goto('/');
  const ratios = await page.evaluate(() => {
    const css = getComputedStyle(document.documentElement);
    const hex = (n: string) => css.getPropertyValue(n).trim();
    const lum = (h: string) => {
      const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const ratio = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    const out: Record<string, number> = {};
    for (const fg of ['--text', '--text-2', '--text-3', '--accent', '--success', '--warn'])
      for (const bg of ['--bg', '--bg-2']) out[`${fg} on ${bg}`] = ratio(hex(fg), hex(bg));
    for (const bg of ['--bg', '--bg-2']) out[`--ui-edge on ${bg}`] = ratio(hex('--ui-edge'), hex(bg));
    return out;
  });
  for (const [k, v] of Object.entries(ratios)) expect(v, k).toBeGreaterThanOrEqual(k.startsWith('--ui-edge') ? 3 : 4.5);
});
