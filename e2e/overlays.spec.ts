import { expect, test, type Page } from '@playwright/test';
import { snap } from './shots';

/** Booster overlays (Laser Guide, X-Ray) and the perfect-solve flourish, driven through the DEV renderer hook. */
type Pt = [number, number];
type Hook = {
  engine: { level: { target: Pt[][]; solution: ({ type: 'cut'; from: Pt; to: Pt } | { type: 'move' })[] } };
  renderer: { showLaser(seg: Pt[] | null): void; showXray(polys: Pt[][] | null): void; flourish(): void };
};
type W = Window & { __cutwise?: Hook };

test.use({ viewport: { width: 390, height: 844 } });

async function open(page: Page, colourSafe: boolean, reducedMotion = false) {
  await page.emulateMedia({ reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  await page.addInitScript((safe) => localStorage.setItem('cutwise.a11y.colorSafe', safe ? '1' : '0'), colourSafe);
  await page.goto('/');
  await page.getByRole('button', { name: /^Start|^Continue/ }).click();
  await page.waitForFunction(() => (window as W).__cutwise?.engine.level.solution.length);
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

const settle = (page: Page, ms: number) => page.evaluate((t) => new Promise<void>((r) => setTimeout(() => requestAnimationFrame(() => r()), t)), ms);

for (const safe of [false, true]) {
  test(`laser guide and x-ray overlays${safe ? ' (colour-safe)' : ''}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, safe);
    const board = page.locator('.board');
    const tag = safe ? 'safe' : 'default';
    await snap(board, `${tag}-0-plain.png`);

    await page.evaluate(() => {
      const { engine, renderer } = (window as W).__cutwise!;
      const first = engine.level.solution.find((s) => s.type === 'cut');
      if (first?.type === 'cut') renderer.showLaser([first.from, first.to]);
    });
    await settle(page, 400);
    await snap(board, `${tag}-1-laser.png`);
    await page.evaluate(() => (window as W).__cutwise!.renderer.showLaser(null));

    await page.evaluate(() => {
      const { engine, renderer } = (window as W).__cutwise!;
      renderer.showXray(engine.level.target);
    });
    await settle(page, 220); // mid scan
    await snap(board, `${tag}-2-xray-scan.png`);
    await settle(page, 700);
    await snap(board, `${tag}-3-xray.png`);
    await page.evaluate(() => (window as W).__cutwise!.renderer.showXray(null));
    await settle(page, 500);
    await snap(board, `${tag}-4-cleared.png`);
    expect(errors).toEqual([]);
  });
}

test('flourish runs and the board returns to rest', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page, false);
  const board = page.locator('.board');
  const before = await board.locator('canvas').boundingBox();
  await page.evaluate(() => (window as W).__cutwise!.renderer.flourish());
  await settle(page, 250);
  await snap(board, 'flourish-mid.png');
  await settle(page, 800);
  expect(await board.locator('canvas').boundingBox()).toEqual(before);
  expect(errors).toEqual([]);
});

test('reduced motion: overlays show statically and flourish is a no-op', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page, false, true);
  await page.evaluate(() => {
    const { engine, renderer } = (window as W).__cutwise!;
    renderer.showXray(engine.level.target);
    renderer.flourish();
  });
  await settle(page, 100);
  await snap(page.locator('.board'), 'reduced-xray.png');
  expect(errors).toEqual([]);
});
