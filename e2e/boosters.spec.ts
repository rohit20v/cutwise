import { expect, test, type Page } from '@playwright/test';
import { snap } from './shots';

/** Let sheet entrances and the card flip finish before a screenshot. */
const settle = (page: Page) => page.waitForTimeout(1200);

/** Booster economy: Boost, Lucky crate, Streak Keeper, Second Chance, Bonus (wheel, Happy Hour, stash). */
const KEY = 'cutwise.progress.v1';
type Pt = [number, number];
type Hook = {
  engine: {
    cuts: number;
    level: { solution: ({ type: 'cut'; from: Pt; to: Pt } | { type: 'move'; pick: Pt; rotate?: number; anchor: Pt; to: Pt })[] };
    pieces: { id: string; shape: Pt[] }[];
    tryCut(a: Pt, b: Pt): { ok: boolean };
    commitTransform(id: string, t: { rot: number; tx: number; ty: number }, snap: number): void;
  };
  renderer: { showLaser(seg: Pt[] | null): void; showXray(polys: Pt[][] | null): void };
};
type W = Window & { __cutwise?: Hook; __calls?: { laser: (Pt[] | null)[]; xray: (Pt[][] | null)[] } };

test.use({ viewport: { width: 390, height: 844 } });

interface Seed {
  chips?: number;
  xp?: number;
  streak?: number;
  bestStreak?: number;
  boosters?: Partial<Record<'laser' | 'xray' | 'shield' | 'golden', number>>;
  wheel?: { charges: number; readyAt: number };
  happy?: { charges: number; until: number; readyAt: number };
}

/** Seed once (reloads keep what the app saved). */
async function seed(page: Page, meta: Seed = {}) {
  await page.addInitScript(
    ([key, m]) => {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, JSON.stringify({ version: 1, levels: {}, settings: {}, meta: { v: 1, chips: 200, xp: 0, ...(m as object) } }));
    },
    [KEY, meta] as const,
  );
}

const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').meta, KEY);

async function startLevel(page: Page, url = '/') {
  await page.goto(url);
  await page.getByRole('button', { name: /^Start|^Continue/ }).click();
  await page.waitForFunction(() => (window as W).__cutwise?.engine.level.solution.length);
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

/** Plays the authored solution through the engine. `extraCuts` pretends the player used more cuts (Par Shield tests). */
async function solve(page: Page, extraCuts = 0) {
  await page.evaluate((extra) => {
    const e = (window as W).__cutwise!.engine;
    const inside = (p: Pt, poly: Pt[]) => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i];
        const [xj, yj] = poly[j];
        if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    for (const s of e.level.solution) {
      if (s.type === 'cut') {
        if (!e.tryCut(s.from, s.to).ok) throw new Error('cut rejected');
      } else {
        const piece = e.pieces.find((p) => inside(s.pick, p.shape))!;
        const rot = (((s.rotate ?? 0) % 360) + 360) % 360;
        const r = (rot * Math.PI) / 180;
        const c = Math.round(Math.cos(r));
        const sn = Math.round(Math.sin(r));
        if (extra && s === e.level.solution[e.level.solution.length - 1]) e.cuts += extra;
        e.commitTransform(piece.id, { rot, tx: s.to[0] - (s.anchor[0] * c - s.anchor[1] * sn), ty: s.to[1] - (s.anchor[0] * sn + s.anchor[1] * c) }, 0);
      }
    }
  }, extraCuts);
}

/** Records every showLaser / showXray call. */
const spyOverlays = (page: Page) =>
  page.evaluate(() => {
    const w = window as W;
    const calls: NonNullable<W['__calls']> = (w.__calls = { laser: [], xray: [] });
    const r = w.__cutwise!.renderer;
    const laser = r.showLaser.bind(r);
    const xray = r.showXray.bind(r);
    r.showLaser = (s) => (calls.laser.push(s), laser(s));
    r.showXray = (p) => (calls.xray.push(p), xray(p));
  });

async function collectTestAd(page: Page) {
  const modal = page.getByRole('dialog', { name: 'Test ad · no real ad network' });
  await expect(modal).toBeVisible();
  await modal.getByRole('button', { name: 'Collect reward' }).click({ timeout: 9000 });
  await expect(modal).toHaveCount(0);
}

const openBonus = async (page: Page, url = '/') => {
  await page.goto(url);
  await page.getByRole('button', { name: /^Bonus/ }).click();
  await expect(page.getByRole('heading', { name: 'Bonus', level: 1 })).toBeVisible();
};

test.describe('no ad provider: chips are the only route and nothing is hidden', () => {
  test('Bonus wheel: three chip charges spin it, then it locks for an hour', async ({ page }) => {
    await seed(page, { chips: 100 });
    await openBonus(page);
    const wheel = page.getByTestId('wheel');
    await expect(wheel).not.toContainText(/watch an ad/i);
    await expect(wheel.getByRole('list', { name: 'Wheel odds' })).toContainText('Big haul');
    await settle(page);
    await snap(page, 'bonus-home.png');
    for (const label of [/^Charge \(1 of 3\)/, /^Charge \(2 of 3\)/]) {
      await wheel.getByRole('button', { name: label }).click();
    }
    await expect(wheel).toContainText('2 of 3 charged');
    expect((await saved(page)).chips).toBe(60);
    await wheel.getByRole('button', { name: /^Spin · 20 wood chips/ }).click();
    const prize = page.getByRole('dialog', { name: 'Bonus wheel' });
    await expect(prize).toBeVisible({ timeout: 8000 });
    await settle(page);
    await snap(page, 'bonus-wheel-result.png');
    await prize.getByRole('button', { name: /Nice!|Use it now/ }).click();
    await expect(wheel.getByTestId('wheel-cooldown')).toHaveText('Ready in 60 min');
    const m = await saved(page);
    expect(m.wheel.charges).toBe(0);
    expect(m.wheel.readyAt - Date.now()).toBeGreaterThan(59 * 60_000);
    // chips were spent (60) and a prize may have added some; never less than 40 + 0.
    expect(m.chips + Object.values(m.boosters as Record<string, number>).reduce((a, b) => a + b, 0) * 0).toBeGreaterThanOrEqual(40);
    await page.reload();
    await page.getByRole('button', { name: /^Bonus/ }).click();
    await expect(page.getByTestId('wheel-cooldown')).toBeVisible();
  });

  test('unaffordable charge says so and costs nothing', async ({ page }) => {
    await seed(page, { chips: 5 });
    await openBonus(page);
    const btn = page.getByTestId('wheel').getByRole('button', { name: /^Charge \(1 of 3\)/ });
    await btn.click({ force: true }); // aria-disabled: still clickable, and says why
    await expect(page.getByTestId('wheel').getByRole('status').filter({ hasText: 'Need 15 more chips' })).toBeVisible();
    expect((await saved(page)).chips).toBe(5);
  });

  test('wheel becomes ready again when the hour is up', async ({ page }) => {
    await seed(page, { chips: 100, wheel: { charges: 0, readyAt: Date.now() + 42 * 60_000 } });
    await openBonus(page);
    await expect(page.getByTestId('wheel-cooldown')).toHaveText('Ready in 42 min');
    await settle(page);
    await snap(page, 'bonus-cooldown.png');
    await page.evaluate((k) => {
      const d = JSON.parse(localStorage.getItem(k)!);
      d.meta.wheel.readyAt = Date.now() + 2000;
      localStorage.setItem(k, JSON.stringify(d));
    }, KEY);
    await page.reload();
    await page.getByRole('button', { name: /^Bonus/ }).click();
    await expect(page.getByTestId('wheel').getByRole('button', { name: /^Charge \(1 of 3\)/ })).toBeVisible({ timeout: 6000 });
  });

  test('Happy Hour: three chip charges give 30 minutes of double chips, shown in the HUD', async ({ page }) => {
    await seed(page, { chips: 100 });
    await openBonus(page);
    const card = page.getByTestId('happy');
    await card.getByRole('button', { name: /^Charge \(1 of 3\)/ }).click();
    await card.getByRole('button', { name: /^Charge \(2 of 3\)/ }).click();
    await card.getByRole('button', { name: /^Start Happy Hour/ }).click();
    await expect(card.getByTestId('happy-active')).toContainText('Active · 30 min left');
    await expect(card.getByTestId('happy-cooldown')).toHaveText('Ready again in 60 min');
    const m = await saved(page);
    expect(m.chips).toBe(55);
    expect(m.happy.until - Date.now()).toBeGreaterThan(29 * 60_000);
    await settle(page);
    await snap(page, 'bonus-happy-active.png');
    await page.getByRole('button', { name: 'Home' }).click();
    await page.getByRole('button', { name: /^Start|^Continue/ }).click();
    await expect(page.getByTestId('happy-chip')).toContainText('Happy Hour ×2');
    await page.waitForFunction(() => (window as W).__cutwise?.engine.level.solution.length);
    await solve(page);
    const sheet = page.getByRole('dialog', { name: /Level complete/ });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('list', { name: 'Rewards' })).toContainText('×2');
  });

  test('in-level Boost with chips reveals one booster and applies it', async ({ page }) => {
    await seed(page, { chips: 100 });
    await startLevel(page);
    await page.getByRole('button', { name: /^Boost/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Boost' });
    await expect(sheet).not.toContainText(/watch an ad/i);
    await settle(page);
    await snap(page, 'boost-sheet.png');
    await sheet.getByRole('button', { name: /^Get a random booster · 30 wood chips/ }).click();
    await expect(page.getByRole('dialog', { name: 'Boost applied' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Boost applied' }).getByRole('status')).toContainText(/Laser Guide|X-Ray|Par Shield|Golden Saw/);
    await expect(page.getByRole('dialog', { name: 'Boost applied' }).getByRole('button', { name: 'Back to cutting' })).toBeFocused();
    await settle(page);
    await snap(page, 'boost-reveal.png');
    await page.getByRole('button', { name: 'Back to cutting' }).click();
    expect((await saved(page)).chips).toBe(70);
    const boosted = page.getByRole('button', { name: /^Boosted/ });
    await expect(boosted).toBeDisabled(); // once per attempt
  });

  test('Lucky crate: odds first, chips open it, the prize is paid and the crate is once per solve', async ({ page }) => {
    await seed(page, { chips: 100 });
    await startLevel(page);
    await solve(page);
    const sheet = page.getByRole('dialog', { name: /Level complete/ });
    await expect(sheet).toBeVisible();
    const before = (await saved(page)).chips;
    await sheet.getByRole('button', { name: 'Open crate' }).click();
    const odds = sheet.getByRole('list', { name: 'Odds' });
    await expect(odds).toContainText('60%');
    await expect(odds).toContainText('30%');
    await expect(odds).toContainText('10%');
    await expect(sheet).not.toContainText(/watch an ad/i);
    await sheet.getByRole('button', { name: 'Open for 40 wood chips' }).scrollIntoViewIfNeeded();
    await settle(page);
    await snap(page, 'crate-odds.png');
    await sheet.getByRole('button', { name: 'Open for 40 wood chips' }).click();
    await expect(sheet.locator('.prize')).toBeVisible();
    await expect(sheet.getByRole('button', { name: /Open for/ })).toHaveCount(0);
    await settle(page);
    await snap(page, 'crate-result.png');
    const m = await saved(page);
    const stash = Object.values(m.boosters as Record<string, number>).reduce((a, b) => a + b, 0);
    const rented = Object.keys(m.rentals).length;
    expect(m.chips !== before - 40 || stash > 0 || rented > 0).toBe(true);
  });

  test('Streak Keeper: a broken 3-star streak can be kept with chips, once', async ({ page }) => {
    await seed(page, { chips: 100, streak: 4, bestStreak: 4 });
    await startLevel(page);
    await solve(page, 1); // one cut over par = two stars → streak breaks
    const sheet = page.getByRole('dialog', { name: /Level complete/ });
    await expect(sheet).toBeVisible();
    const keeper = sheet.getByRole('region', { name: /Your 4-streak just ended/ });
    await expect(keeper).toBeVisible();
    await keeper.scrollIntoViewIfNeeded();
    await settle(page);
    await snap(page, 'streak-keeper.png');
    expect((await saved(page)).streak).toBe(0);
    const chips = (await saved(page)).chips;
    await keeper.getByRole('button', { name: /^Keep your 4 streak · 30 wood chips/ }).click();
    await expect(sheet.getByRole('region', { name: /Streak kept: 4 in a row/ })).toBeVisible();
    const m = await saved(page);
    expect(m.streak).toBe(4);
    expect(m.chips).toBe(chips - 30);
    await expect(sheet.getByRole('button', { name: /^Keep your/ })).toHaveCount(0);
  });

  test('stash: Laser Guide is free, points at the exact next cut and clears once it is made', async ({ page }) => {
    await seed(page, { chips: 0, boosters: { laser: 2, xray: 1 } });
    await startLevel(page);
    await spyOverlays(page);
    await expect(page.getByRole('button', { name: /^Boost/ })).toContainText('3 in your stash');
    await page.getByRole('button', { name: /^Boost/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Boost' });
    await expect(sheet.getByRole('button', { name: /Laser Guide/ })).toBeFocused();
    await sheet.getByRole('button', { name: /Laser Guide/ }).click();
    await page.getByRole('button', { name: 'Back to cutting' }).click();
    const first = await page.evaluate(() => {
      const e = (window as W).__cutwise!.engine;
      const c = e.level.solution[0];
      return c.type === 'cut' ? [c.from, c.to] : null;
    });
    const calls = await page.evaluate(() => (window as W).__calls!.laser);
    const shown = calls.filter(Boolean);
    expect(shown).toHaveLength(1);
    // The chord lies on the authored first cut line (same line, endpoints on the plank edge).
    const [a, b] = shown[0]!;
    const [f, t] = first!;
    const cross = (p: Pt) => Math.abs((p[0] - f[0]) * (t[1] - f[1]) - (p[1] - f[1]) * (t[0] - f[0]));
    expect(cross(a) + cross(b)).toBeLessThan(0.1);
    expect((await saved(page)).boosters).toMatchObject({ laser: 1, xray: 1 });
    await page.evaluate(([from, to]) => (window as W).__cutwise!.engine.tryCut(from, to), first as [Pt, Pt]);
    await expect.poll(() => page.evaluate(() => (window as W).__calls!.laser.at(-1))).toBeNull();
  });

  test('stash: X-Ray shows the solution pieces for 3 seconds', async ({ page }) => {
    await seed(page, { boosters: { xray: 1 } });
    await startLevel(page);
    await spyOverlays(page);
    await page.getByRole('button', { name: /^Boost/ }).click();
    await page.getByRole('dialog', { name: 'Boost' }).getByRole('button', { name: /X-Ray/ }).click();
    await page.getByRole('button', { name: 'Back to cutting' }).click();
    await expect.poll(() => page.evaluate(() => (window as W).__calls!.xray.filter(Boolean).length)).toBe(1);
    const polys = await page.evaluate(() => (window as W).__calls!.xray.find(Boolean)!.length);
    expect(polys).toBe(2);
    await expect.poll(() => page.evaluate(() => (window as W).__calls!.xray.at(-1)), { timeout: 5000 }).toBeNull();
  });

  test('Golden Saw doubles chips and XP and shows on the HUD and the sheet', async ({ page }) => {
    await seed(page, { chips: 0, boosters: { golden: 1 } });
    await startLevel(page);
    await page.getByRole('button', { name: /^Boost/ }).click();
    await page.getByRole('dialog', { name: 'Boost' }).getByRole('button', { name: /Golden Saw/ }).click();
    await page.getByRole('button', { name: 'Back to cutting' }).click();
    await expect(page.getByTestId('golden-chip')).toBeVisible();
    await settle(page);
    await snap(page, 'golden-hud.png');
    await snap(page.locator('.toolbar'), 'toolbar.png');
    await solve(page);
    const sheet = page.getByRole('dialog', { name: /Level complete/ });
    await expect(sheet.getByTestId('golden-badge')).toBeVisible();
    await expect(sheet.getByRole('list', { name: 'Rewards' })).toContainText('×2');
    const m = await saved(page);
    expect(m.chips).toBeGreaterThan(0);
    expect(m.chips % 2).toBe(0);
  });

  test('Par Shield: one cut over par keeps three stars and the sheet says it was used', async ({ page }) => {
    await seed(page, { boosters: { shield: 1 } });
    await startLevel(page);
    await page.getByRole('button', { name: /^Boost/ }).click();
    await page.getByRole('dialog', { name: 'Boost' }).getByRole('button', { name: /Par Shield/ }).click();
    await page.getByRole('button', { name: 'Back to cutting' }).click();
    await solve(page, 1);
    const sheet = page.getByRole('dialog', { name: /Level complete/ });
    await expect(sheet.getByTestId('shield-badge')).toContainText('Par Shield used');
    await expect(sheet.getByRole('img', { name: '3 of 3 stars' })).toBeVisible();
    await expect(sheet).toContainText('1 over par');
    expect((await saved(page)).streak).toBe(1); // counted as a three-star clear
  });

  test('Second Chance adds 15 s once per run', async ({ page }) => {
    await seed(page, { chips: 100 });
    await page.addInitScript(() => ((window as unknown as { __cutwiseLimitMs: number }).__cutwiseLimitMs = 5_000));
    await page.clock.install();
    await page.goto('/');
    await page.getByRole('button', { name: 'Commissions' }).click();
    await page.getByRole('button', { name: /Time attack/ }).click();
    await page.waitForFunction(() => (window as W).__cutwise?.engine.level.solution.length);
    await page.clock.runFor(7_000);
    const over = page.getByRole('alertdialog', { name: 'Time’s up' });
    await expect(over).toBeVisible();
    await settle(page);
    await snap(page, 'second-chance.png');
    await over.getByRole('button', { name: '+15 seconds · 25 wood chips' }).click();
    await expect(over).toHaveCount(0);
    expect((await saved(page)).chips).toBe(75);
    await expect(page.getByTestId('clock')).toHaveText('0:15');
    await page.clock.runFor(17_000);
    await expect(over).toBeVisible();
    await expect(over.getByRole('button', { name: /\+15 seconds/ })).toHaveCount(0); // once per run
  });
});

test.describe('test ads (?testads)', () => {
  test('Bonus wheel: three ads charge it, the spin pays, the cooldown starts', async ({ page }) => {
    test.setTimeout(90_000);
    await seed(page, { chips: 0 });
    await openBonus(page, '/?testads');
    const wheel = page.getByTestId('wheel');
    await expect(wheel.getByRole('button', { name: /^Watch an ad to charge \(1 of 3\)/ })).toBeVisible();
    await expect(wheel.getByRole('button', { name: /wood chips/ })).toBeVisible(); // chips stay available beside the ad
    await wheel.getByRole('button', { name: /^Watch an ad to charge \(1 of 3\)/ }).click();
    await collectTestAd(page);
    await expect(wheel).toContainText('1 of 3 charged');
    await wheel.getByRole('button', { name: /^Watch an ad to charge \(2 of 3\)/ }).click();
    await collectTestAd(page);
    await wheel.getByRole('button', { name: /^Watch an ad and spin/ }).click();
    await collectTestAd(page);
    await expect(page.getByRole('dialog', { name: 'Bonus wheel' })).toBeVisible({ timeout: 8000 });
    await page.getByRole('dialog', { name: 'Bonus wheel' }).getByRole('button', { name: /Nice!|Use it now/ }).click();
    await expect(page.getByTestId('wheel-cooldown')).toHaveText('Ready in 60 min');
  });

  test('closing a wheel ad early gives no charge', async ({ page }) => {
    await seed(page, { chips: 0 });
    await openBonus(page, '/?testads');
    await page.getByTestId('wheel').getByRole('button', { name: /^Watch an ad to charge \(1 of 3\)/ }).click();
    const modal = page.getByRole('dialog', { name: 'Test ad · no real ad network' });
    await modal.getByRole('button', { name: 'Close (no reward)' }).click();
    await expect(page.getByTestId('wheel')).toContainText('0 of 3 charged');
    await expect(page.getByTestId('wheel')).toContainText('closed early');
  });

  test('Happy Hour starts after three ads', async ({ page }) => {
    test.setTimeout(90_000);
    await seed(page, { chips: 0 });
    await openBonus(page, '/?testads');
    const card = page.getByTestId('happy');
    for (const label of [/^Watch an ad to charge \(1 of 3\)/, /^Watch an ad to charge \(2 of 3\)/, /^Watch an ad to start Happy Hour/]) {
      await card.getByRole('button', { name: label }).click();
      await collectTestAd(page);
    }
    await expect(card.getByTestId('happy-active')).toBeVisible();
  });

  test('Lucky crate by ad, and the odds were visible first', async ({ page }) => {
    await seed(page, { chips: 0 });
    await startLevel(page, '/?testads');
    await solve(page);
    const sheet = page.getByRole('dialog', { name: /Level complete/ });
    await sheet.getByRole('button', { name: 'Open crate' }).click();
    await expect(sheet.getByRole('list', { name: 'Odds' })).toContainText('A random booster');
    await sheet.getByRole('button', { name: 'Watch an ad to open' }).click();
    await collectTestAd(page);
    await expect(sheet.locator('.prize')).toBeVisible();
  });

  test('Boost by ad reveals and applies a booster', async ({ page }) => {
    await seed(page, { chips: 0 });
    await startLevel(page, '/?testads');
    await expect(page.getByRole('button', { name: /^Boost/ })).toContainText('watch an ad');
    await page.getByRole('button', { name: /^Boost/ }).click();
    await page.getByRole('dialog', { name: 'Boost' }).getByRole('button', { name: 'Watch an ad for a random booster' }).click();
    await collectTestAd(page);
    await expect(page.getByRole('dialog', { name: 'Boost applied' })).toBeVisible();
    await page.getByRole('button', { name: 'Back to cutting' }).click();
    await expect(page.getByRole('button', { name: /^Boosted/ })).toBeDisabled();
    expect((await saved(page)).chips).toBe(0); // no chips were spent
  });
});

test('Bonus screen lists the stash with what each booster does', async ({ page }) => {
  await seed(page, { boosters: { laser: 2, shield: 1 } });
  await openBonus(page);
  const stash = page.getByTestId('stash');
  await expect(stash).toContainText('Laser Guide');
  await expect(stash.getByLabel('2 owned')).toBeVisible();
  await expect(stash).toContainText('Shows the exact next cut');
  await expect(stash).toContainText('double chips and XP');
  await settle(page);
  await snap(page, 'bonus-stash.png');
});
