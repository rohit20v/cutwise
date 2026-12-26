import { expect, test, type Page } from '@playwright/test';
import { snap } from './shots';

/** Colour-safe board: Settings toggle persists and drives the renderer; screenshots for review. */
type Pt = [number, number];
interface Piece { id: string; shape: Pt[]; transform: { tx: number; ty: number; rot: number } }
interface Hook {
  engine: {
    level: { id: string };
    pieces: Piece[];
    tryCut(a: Pt, b: Pt): { ok: boolean };
    commitTransform(id: string, t: Piece['transform'], snap: number): void;
    select(id: string | null): void;
    setTool(t: string): void;
  };
  renderer: { colorSafe: boolean };
}
type W = Window & { __cutwise?: Hook };
test.use({ viewport: { width: 390, height: 844 } });
const KEY = 'cutwise.a11y.colorSafe';

const settle = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 150)))));

async function openLevel(page: Page) {
  const done = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1 };
  const levels = Object.fromEntries(['first-cut', 'stack', 'turn', 'slant'].map((id) => [id, done]));
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), ['cutwise.progress.v1', JSON.stringify({ version: 1, levels, settings: { sound: false, haptics: false } })] as const);
  await page.reload();
  await page.getByRole('button', { name: 'All levels' }).click();
  await page.getByRole('button', { name: /^Level 5, / }).click();
  await page.waitForFunction(() => (window as W).__cutwise?.engine.level.id === 'three-strips');
}

/** Three strips: left one fitted in the first slot (✓), middle one selected and overlapping it, right one untouched; lower target stays uncovered. */
async function midPlay(page: Page) {
  await page.evaluate(() => {
    const { engine } = (window as W).__cutwise!;
    engine.tryCut([4.5, 13], [4.5, 17]);
    const minX = (p: Piece) => Math.min(...p.shape.map((q) => q[0]));
    // After the first cut the right part is one piece; cut it again.
    engine.tryCut([7.5, 13], [7.5, 17]);
    const [a, b] = [...engine.pieces].sort((p, q) => minX(p) - minX(q));
    engine.commitTransform(a.id, { tx: 3, ty: -12.5, rot: 0 }, 0);
    engine.commitTransform(b.id, { tx: 0.8, ty: -11, rot: 0 }, 0);
    engine.setTool('move');
    engine.select(b.id);
  });
  await settle(page);
}

test('Settings toggle persists and the renderer follows it (and can be switched live)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
  const sw = page.getByRole('switch', { name: 'Colour-safe board' });
  await expect(sw).toBeVisible();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe('1');
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('switch', { name: 'Colour-safe board' })).toHaveAttribute('aria-checked', 'true');
  await page.goBack().catch(() => undefined);
  await page.goto('/');
  await openLevel(page);
  expect(await page.evaluate(() => (window as W).__cutwise!.renderer.colorSafe)).toBe(true);
});

test('screenshots OFF vs ON vs greyscale / deuteranopia filters', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await openLevel(page);
  expect(await page.evaluate(() => (window as W).__cutwise!.renderer.colorSafe)).toBe(false);
  await midPlay(page);
  const board = page.locator('.board');
  await snap(board, `colorsafe-off.png`);

  // Flip it live from storage-backed store through the real UI path is covered above; here use the module.
  await page.evaluate(async () => {
    const m = await import(/* @vite-ignore */ ('/src/game/a11y/' + 'colorSafe.ts'));
    m.setColorSafe(true);
  });
  await settle(page);
  expect(await page.evaluate(() => (window as W).__cutwise!.renderer.colorSafe)).toBe(true);
  await snap(board, `colorsafe-on.png`);
  await snap(page, `colorsafe-on-full.png`);

  // Colour-vision simulations over the same board (CSS filters).
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<svg width="0" height="0" style="position:absolute"><filter id="deut"><feColorMatrix type="matrix" values="0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0"/></filter></svg>`,
    );
  });
  for (const [name, f] of [['grey', 'grayscale(1)'], ['deut', 'url(#deut)']] as const) {
    await page.evaluate((v) => (document.documentElement.style.filter = v), f);
    await snap(board, `colorsafe-on-${name}.png`);
  }
  await page.evaluate(async () => {
    const m = await import(/* @vite-ignore */ ('/src/game/a11y/' + 'colorSafe.ts'));
    m.setColorSafe(false);
  });
  await snap(board, `colorsafe-off-deut.png`);
  await page.evaluate(() => (document.documentElement.style.filter = ''));
  expect(await page.evaluate(() => (window as W).__cutwise!.renderer.colorSafe)).toBe(false);
  expect(errors).toEqual([]);
});
