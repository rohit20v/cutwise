import { test, expect } from '@playwright/test';
import { CAMPAIGN_INFO } from '../src/game/levels/levelIndex';
import { snap } from './shots';

/** Level tiles with 3 stars + under-par medal + stamp must fit their tile (stamp is icon-only) at 320 px and up. */
const KEY = 'cutwise.progress.v1';

for (const width of [320, 390]) {
  test(`tile rows stay inside their tiles at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 700 : 844 });
    const ids = CAMPAIGN_INFO.slice(0, 6).map((l) => l.id);
    const done = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1, underPar: true };
    const save = {
      version: 1,
      levels: Object.fromEntries(ids.map((id) => [id, done])),
      settings: {},
      meta: { v: 1, chips: 0, xp: 0, earned: 0, cleared: ids, stamps: ids },
    };
    await page.addInitScript(([k, v]) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, v);
    }, [KEY, JSON.stringify(save)]);
    await page.goto('/');
    await page.getByRole('button', { name: 'All levels' }).click();
    const tile = page.getByRole('button', { name: /^Level 1, .*Master Craftsman stamp earned/ });
    await expect(tile).toBeVisible();
    await expect(tile.locator('.level-tile__stamp')).toBeVisible();
    const overflow = await page.$$eval('.level-tile', (tiles) =>
      tiles.flatMap((t) => {
        const box = t.getBoundingClientRect();
        return [...t.querySelectorAll('.level-tile__stars, .level-tile__stars > *')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left < box.left - 0.5 || r.right > box.right + 0.5;
        }).length;
      }),
    );
    expect(overflow.reduce((a, b) => a + b, 0)).toBe(0);
    await snap(page, `tiles-${width}.png`);
  });
}
