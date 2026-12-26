import { expect, test, type Page } from '@playwright/test';

const KEY = 'cutwise.progress.v1';
type Pt = [number, number];
type Hook = { engine: { level: { id: string } }; renderer: { boardToScreen(p: Pt): Pt } };

/** Computed `--bg` per theme (the page ground). */
const THEMES = { workshop: '#20211f', kyoto: '#f2ede1', inkpop: '#121a3f', nordic: '#f4f1ea', arcade: '#1a0f2e', forest: '#151e15' } as const;
type Id = keyof typeof THEMES;

const save = (theme: Id) => ({
  version: 1,
  levels: {},
  settings: {},
  meta: { v: 1, chips: 900, xp: 900, earned: 900, streak: 3, bestStreak: 3, cleared: [], owned: ['nordic', 'forest', 'kyoto', 'inkpop', 'arcade'], achievements: {}, equipped: { theme } },
});

async function seed(page: Page, theme: Id) {
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(save(theme))] as const);
}

const token = (page: Page, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

async function startLevel(page: Page) {
  await page.getByRole('button', { name: /^(Start|Continue)/ }).click();
  await page.waitForFunction(() => (window as unknown as { __cutwise?: Hook }).__cutwise?.engine.level.id === 'first-cut');
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

for (const [id, bg] of Object.entries(THEMES) as [Id, string][]) {
  test(`${id}: applied from a saved equip, tokens resolve, level renders`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await seed(page, id);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', id);
    expect(await token(page, '--bg')).toBe(bg);
    await expect(page.getByRole('button', { name: /^(Start|Continue)/ })).toBeVisible();
    await startLevel(page);
    await expect(page.locator('.board canvas')).toBeVisible();
    // The browser chrome colour follows the page.
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', bg);
    expect(errors).toEqual([]);
  });
}

test('theme CSS is scoped: workshop has no overrides', async ({ page }) => {
  await seed(page, 'workshop');
  await page.goto('/');
  expect(await token(page, '--accent')).toBe('#d98245');
  expect(await token(page, '--indigo')).toBe('');
});

/** Screenshots for design review: THEME_SHOTS=/tmp/themes npx playwright test e2e/themes.spec.ts */
const OUT = process.env.THEME_SHOTS;
for (const id of Object.keys(THEMES) as Id[]) {
  test(`${id}: screenshots`, async ({ page }, info) => {
    test.skip(!OUT, 'set THEME_SHOTS to a directory');
    const size = info.project.name === 'mobile' ? '390' : '1440';
    await page.setViewportSize(size === '390' ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await seed(page, id);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', id);
    await page.waitForTimeout(size === '390' ? 1600 : 7000); // desktop: let a plan finish drawing
    await page.screenshot({ path: `${OUT}/${id}-${size}-home.png` });
    if (size !== '390') return;
    await page.getByRole('button', { name: /^Workshop$/ }).click();
    await page.getByRole('tab', { name: /Shop/ }).click();
    await page.getByRole('heading', { name: 'Themes' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/${id}-390-shop.png` });
    await page.goto('/');
    await page.getByRole('button', { name: 'All levels' }).click();
    await page.screenshot({ path: `${OUT}/${id}-390-levels.png` });
    await page.goto('/');
    await startLevel(page);
    const at = (p: Pt) => page.evaluate((pt) => (window as unknown as { __cutwise: Hook }).__cutwise.renderer.boardToScreen(pt), p);
    const drag = async (a: Pt, b: Pt) => {
      const [s, e] = [await at(a), await at(b)];
      await page.mouse.move(s[0], s[1]);
      await page.mouse.down();
      await page.mouse.move(e[0], e[1], { steps: 12 });
      await page.mouse.up();
    };
    await drag([6, 12], [6, 16]);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${id}-390-play.png` });
    await page.getByRole('button', { name: /Move/ }).click();
    await drag([4.5, 14], [6, 5]);
    await expect(page.getByRole('dialog', { name: 'Level complete' })).toBeVisible();
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `${OUT}/${id}-390-complete.png` });
  });
}
