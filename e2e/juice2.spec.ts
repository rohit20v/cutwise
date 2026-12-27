import { expect, test, type Page } from '@playwright/test';
import { snap } from './shots';

/** Board juice, round two: slow-mo solve, combo heat, sawdust pile. DEV hook `window.__cutwise`. */
type Pt = [number, number];
type Hook = {
  engine: { level: { id: string }; solved: boolean };
  renderer: {
    boardToScreen(p: Pt): Pt;
    pileSize: number;
    effects: { setHeat(n: number): void; heated: boolean };
    app: { render: () => void };
    canvas: HTMLCanvasElement;
  };
};
type W = Window & { __cutwise?: Hook; __renders?: number; __slowmo?: { at: number }[] };

const POWER = '/src/game/platform/power.ts';
const PROGRESS_KEY = 'cutwise.progress.v1';
const done = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1 };

async function open(page: Page, opts: { reduced?: boolean; safe?: boolean } = {}) {
  await page.emulateMedia({ reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  const levels = Object.fromEntries(['first-cut', 'stack', 'turn', 'slant'].map((id) => [id, done]));
  await page.addInitScript(
    ([k, v, safe]) => {
      localStorage.setItem(k, v);
      localStorage.setItem('cutwise.a11y.colorSafe', safe);
    },
    [PROGRESS_KEY, JSON.stringify({ version: 1, levels, settings: {} }), opts.safe ? '1' : '0'],
  );
  await page.goto('/');
  await page.getByRole('button', { name: /^Continue/ }).click();
  await page.waitForFunction(() => (window as W).__cutwise?.engine.level.id === 'three-strips');
  await page.evaluate(() => {
    const w = window as W;
    w.__renders = 0;
    w.__slowmo = [];
    const r = w.__cutwise!.renderer;
    const orig = r.app.render.bind(r.app);
    r.app.render = () => {
      w.__renders!++;
      orig();
    };
    r.canvas.addEventListener('cutwise:slowmo', () => w.__slowmo!.push({ at: performance.now() }));
  });
}

const toScreen = (page: Page, p: Pt) => page.evaluate((pt) => (window as W).__cutwise!.renderer.boardToScreen(pt), p);
async function drag(page: Page, from: Pt, to: Pt, steps = 12, hold = false) {
  const [a, b] = await Promise.all([toScreen(page, from), toScreen(page, to)]);
  await page.mouse.move(a[0], a[1]);
  await page.mouse.down();
  await page.mouse.move(b[0], b[1], { steps });
  if (!hold) await page.mouse.up();
}
async function playPerfect(page: Page) {
  await drag(page, [4.5, 13], [4.5, 17]);
  await drag(page, [7.5, 13], [7.5, 17]);
  await page.getByRole('button', { name: /Move/ }).click();
  await drag(page, [3, 15], [6, 2.5], 20);
  await drag(page, [6, 15], [6, 4.5], 20);
  await drag(page, [9, 15], [6, 6.5], 20);
}
const renders = (page: Page) => page.evaluate(() => (window as W).__renders!);
/** Renders during `ms` of idle time. */
async function rendersIn(page: Page, ms: number) {
  const a = await renders(page);
  await page.waitForTimeout(ms);
  return (await renders(page)) - a;
}

for (const safe of [false, true]) {
  test(`combo heat warms the guide, cools on a plain cut, and idles without rendering${safe ? ' (colour-safe)' : ''}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, { safe });
    await page.evaluate(() => (window as W).__cutwise!.renderer.effects.setHeat(5));
    await drag(page, [4.5, 13], [4.5, 16], 10, true);
    await page.waitForTimeout(250);
    await snap(page.locator('.board'), `heat-5${safe ? '-safe' : ''}.png`);
    await page.evaluate(() => (window as W).__cutwise!.renderer.effects.setHeat(3));
    await page.waitForTimeout(100);
    await snap(page.locator('.board'), `heat-3${safe ? '-safe' : ''}.png`);
    await page.mouse.up(); // first perfect cut: combo 1 → not hot
    expect(await page.evaluate(() => (window as W).__cutwise!.renderer.effects.heated)).toBe(false);
    await page.waitForTimeout(1600); // let the dust settle
    expect(await rendersIn(page, 1200)).toBeLessThanOrEqual(4);
    expect(errors).toEqual([]);
  });
}

test('sawdust piles up per cut, is capped, never blocks input, and sweeps away on a 3-star solve', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await drag(page, [4.5, 13], [4.5, 17]);
  await drag(page, [7.5, 13], [7.5, 17]);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as W).__cutwise!.renderer.pileSize)).toBeGreaterThanOrEqual(1);
  await snap(page.locator('.board'), 'sawdust-pile.png');
  expect(await rendersIn(page, 1200)).toBeLessThanOrEqual(4);
  await page.getByRole('button', { name: /Move/ }).click();
  await drag(page, [3, 15], [6, 2.5], 20);
  await drag(page, [6, 15], [6, 4.5], 20);
  await drag(page, [9, 15], [6, 6.5], 20);
  await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible({ timeout: 3000 });
  await expect.poll(() => page.evaluate(() => (window as W).__cutwise!.renderer.pileSize), { timeout: 3000 }).toBe(0);
  expect(errors).toEqual([]);
});

test('sawdust is capped at many cuts and restart clears it', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 6; i++) await drag(page, [1.5 + i * 1.2, 13], [1.5 + i * 1.2, 17]);
  const n = await page.evaluate(() => (window as W).__cutwise!.renderer.pileSize);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(22);
  await page.getByRole('button', { name: /Restart/ }).click();
  await expect.poll(() => page.evaluate(() => (window as W).__cutwise!.renderer.pileSize), { timeout: 3000 }).toBe(0);
});

test('slow-mo on the solving moment: event fires, sheet is not delayed, rendering stops afterwards', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  await drag(page, [4.5, 13], [4.5, 17]);
  await drag(page, [7.5, 13], [7.5, 17]);
  await page.getByRole('button', { name: /Move/ }).click();
  await drag(page, [3, 15], [6, 2.5], 20);
  await drag(page, [6, 15], [6, 4.5], 20);
  await drag(page, [9, 15], [6, 6.5], 20, true);
  await page.waitForTimeout(100);
  await page.mouse.up();
  await page.waitForTimeout(150);
  // Timed in the page (Playwright's visibility polling is too coarse): the sheet keeps its usual ~1.1 s beat.
  await page.evaluate(() => {
    const w = window as W & { __sheetAt?: number };
    const seen = () => !w.__sheetAt && document.querySelector('.sheet.complete') && (w.__sheetAt = performance.now());
    new MutationObserver(seen).observe(document.body, { childList: true, subtree: true });
    seen();
  });
  await snap(page.locator('.board'), 'slowmo-mid.png');
  await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible({ timeout: 3000 });
  const ev = await page.evaluate(() => (window as W).__slowmo!);
  expect(ev).toHaveLength(1);
  const sheetAt = await page.evaluate(() => (window as W & { __sheetAt?: number }).__sheetAt!);
  expect(sheetAt - ev[0].at).toBeLessThan(1400);
  // Rendering stops afterwards: once the solve animations are over only the twice-a-second safety
  // refresh remains (while combo heat cools), never a render per frame.
  await page.waitForTimeout(2500);
  expect(await rendersIn(page, 1200)).toBeLessThanOrEqual(3);
  expect(errors).toEqual([]);
});

test('reduced motion: no slow-mo event, sawdust fades away', async ({ page }) => {
  await open(page, { reduced: true });
  await playPerfect(page);
  await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible({ timeout: 3000 });
  expect(await page.evaluate(() => (window as W).__slowmo!.length)).toBe(0);
  await expect.poll(() => page.evaluate(() => (window as W).__cutwise!.renderer.pileSize), { timeout: 3000 }).toBe(0);
});

test('low power: no sawdust pile and no slow-mo', async ({ page }) => {
  await open(page);
  await page.evaluate(async (path) => {
    const m = await import(/* @vite-ignore */ path);
    m.setLowPower(true);
  }, POWER);
  await playPerfect(page);
  await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible({ timeout: 3000 });
  expect(await page.evaluate(() => (window as W).__slowmo!.length)).toBe(0);
  await expect.poll(() => page.evaluate(() => (window as W).__cutwise!.renderer.pileSize), { timeout: 3000 }).toBe(0);
});

test('an idle board stops its frame loop; input and engine changes restart it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  const awake = () => page.evaluate(() => (window as unknown as { __cutwise: { renderer: { awake: boolean } } }).__cutwise.renderer.awake);
  // Count every requestAnimationFrame callback scheduled by the page while the board sits still.
  const rafsIn = (ms: number) =>
    page.evaluate(async (wait) => {
      let n = 0;
      const orig = window.requestAnimationFrame;
      window.requestAnimationFrame = (cb) => {
        n++;
        return orig.call(window, cb);
      };
      await new Promise((r) => setTimeout(r, wait));
      window.requestAnimationFrame = orig;
      return n;
    }, ms);
  await expect.poll(awake, { timeout: 4000 }).toBe(false);
  expect(await rafsIn(1000)).toBe(0);
  // A saw stroke wakes it, draws, and it settles again.
  const before = await renders(page);
  await drag(page, [4.5, 13], [4.5, 17]);
  expect(await renders(page)).toBeGreaterThan(before);
  await expect.poll(awake, { timeout: 4000 }).toBe(false);
  // An engine change made without input (keyboard, a booster) also draws.
  const mid = await renders(page);
  await page.evaluate(() => (window as unknown as { __cutwise: { engine: { undo(): void } } }).__cutwise.engine.undo());
  await expect.poll(() => renders(page)).toBeGreaterThan(mid);
  expect(errors).toEqual([]);
});
