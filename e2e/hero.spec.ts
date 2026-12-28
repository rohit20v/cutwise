import { test, expect, type Page } from '@playwright/test';
import { snap } from './shots';

const piece = (page: Page) => page.locator('.hp__a');
const clip = (page: Page) => piece(page).evaluate((el) => getComputedStyle(el).clipPath);
const moved = (page: Page) =>
  piece(page).evaluate((el) => getComputedStyle(el).transform !== 'none');

async function saw(page: Page, from: [number, number], to: [number, number]) {
  const box = (await page.locator('.hp').boundingBox())!;
  await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * ((from[0] + to[0]) / 2), box.y + box.height * ((from[1] + to[1]) / 2), { steps: 4 });
  await page.mouse.move(box.x + box.width * to[0], box.y + box.height * to[1], { steps: 4 });
  await page.mouse.up();
}

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

for (const vp of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test(`hero plank: idle cycle, user cut and heal at ${vp.width}x${vp.height}`, async ({ page }) => {
    test.setTimeout(60_000);
    const errors = trackErrors(page);
    await page.setViewportSize(vp);
    await page.goto('/');
    const plank = page.locator('.hp');
    await expect(plank).toBeVisible();
    await expect(plank).toHaveAttribute('aria-hidden', 'true');
    expect(await plank.getAttribute('tabindex')).toBeNull();
    expect(await plank.evaluate((el) => getComputedStyle(el).touchAction)).toBe('none');
    await snap(page, `idle-${vp.width}.png`);

    // Idle loop: the halves split by themselves.
    await expect.poll(() => moved(page), { timeout: 10_000 }).toBe(true);
    await snap(plank, `mid-split-${vp.width}.png`);
    // ...and are back together a few seconds later.
    await expect.poll(() => moved(page), { timeout: 12_000 }).toBe(false);

    // User cut: a diagonal drag splits along their line.
    const before = await clip(page);
    await saw(page, [0.25, 0.9], [0.4, 0.1]);
    await expect.poll(() => moved(page), { timeout: 3000 }).toBe(true);
    expect(await clip(page)).not.toBe(before);
    await page.waitForTimeout(700);
    await snap(plank, `user-cut-${vp.width}.png`);
    // It heals and the idle loop resumes.
    await expect.poll(() => moved(page), { timeout: 8000 }).toBe(false);
    await expect(page.locator('.hp__stage')).toHaveAttribute('data-mode', 'idle', { timeout: 5000 });

    // A tap only knocks: no cut.
    const box = (await plank.boundingBox())!;
    const c = await clip(page);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    expect(await clip(page)).toBe(c);
    expect(errors).toEqual([]);
  });
}

test('hero plank: no rAF loop while idle, paused when hidden', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as Window & { __raf?: number };
    w.__raf = 0;
    const orig = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => ((w.__raf = (w.__raf ?? 0) + 1), orig(cb));
  });
  await page.goto('/');
  await expect(page.locator('.hp')).toBeVisible();
  await page.waitForTimeout(500);
  const start = await page.evaluate(() => (window as Window & { __raf?: number }).__raf!);
  await page.waitForTimeout(5000);
  const end = await page.evaluate(() => (window as Window & { __raf?: number }).__raf!);
  console.log(`rAF calls over 5 s idle on Home: ${end - start}`);
  expect(end - start).toBe(0);
  // Page hidden: the loop pauses.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.hp')).toHaveAttribute('data-paused', '');
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('static plank; a cut jumps apart and back', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/');
    await page.waitForTimeout(2500);
    expect(await piece(page).evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
    expect(await moved(page)).toBe(false);
    await saw(page, [0.3, 0.95], [0.5, 0.05]);
    await expect.poll(() => moved(page), { timeout: 1000 }).toBe(true);
    await expect.poll(() => moved(page), { timeout: 3000 }).toBe(false);
    expect(errors).toEqual([]);
  });
});

test('hero plank: static two-piece plank paints first, then the interactive one takes over in place', async ({ page }) => {
  await page.goto('/');
  const plank = page.locator('.hp');
  await expect(plank).toBeVisible();
  await expect(page.locator('.hp__piece')).toHaveCount(2);
  await expect(plank).toHaveAttribute('aria-hidden', 'true');
  // Live chunk loaded: seam, dust and the drag line exist and the loop is on.
  await expect(page.locator('.hp__seam')).toBeAttached({ timeout: 8000 });
  await expect(page.locator('.hp__stage')).toHaveAttribute('data-mode', 'idle');
  expect(await page.locator('.hp__a').evaluate((el) => getComputedStyle(el).clipPath)).toContain('polygon');
});

test('hero plank: the oak texture is generated once per session, not on each Home visit', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as Window & { __toDataURL?: number };
    w.__toDataURL = 0;
    const orig = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...a) {
      w.__toDataURL = (w.__toDataURL ?? 0) + 1;
      return orig.apply(this, a);
    };
  });
  await page.goto('/');
  await expect(page.locator('.hp__a')).toHaveCSS('background-image', /url\(/);
  const n = await page.evaluate(() => (window as Window & { __toDataURL?: number }).__toDataURL!);
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.locator('.hp__a')).toHaveCSS('background-image', /url\(/);
  }
  expect(await page.evaluate(() => (window as Window & { __toDataURL?: number }).__toDataURL!)).toBe(n);
});
