import { expect, test, type Page } from '@playwright/test';
import { snap } from './shots';

const KEY = 'cutwise.progress.v1';
const SEEN = 'cutwise.decor.seen.v1';
const CH = ['apprentice', 'journeyman', 'craftsman', 'master', 'toolwall', 'timberyard', 'orders', 'lathe', 'mirror', 'nightshift', 'conveyor', 'warped', 'dovetail'];

const save = (chapters: string[], xp: number, achievements: Record<string, string>, theme = 'workshop') => ({
  version: 1,
  levels: {},
  settings: {},
  meta: { v: 1, chips: 300, xp, earned: 600, streak: 3, bestStreak: 3, cleared: [], owned: ['kyoto', 'nordic', 'forest', 'inkpop', 'arcade'], chapters, achievements, equipped: { theme } },
});

const NEW = save([], 0, {});
const MID = save(CH.slice(0, 4), 600, { 'first-cut': '2026-01-02', 'zero-waste-10': '2026-01-03' });
const LATE = save(CH, 12000, { 'first-cut': '2026-01-02', 'zero-waste-10': '2026-01-02', 'collector-3': '2026-01-02', 'streak-10': '2026-01-02', 'hoard-500': '2026-01-02' });

async function open(page: Page, data: unknown, seen?: unknown) {
  await page.addInitScript(
    ([k, v, sk, sv]) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, v);
      if (sv && !localStorage.getItem(sk)) localStorage.setItem(sk, sv);
    },
    [KEY, JSON.stringify(data), SEEN, seen ? JSON.stringify(seen) : ''] as const,
  );
  await page.goto('/');
  await page.getByRole('button', { name: /^Workshop/ }).first().click();
  await page.getByRole('tab', { name: 'My Workshop' }).click();
  await expect(page.getByRole('img', { name: /Your workshop scene/ })).toBeVisible();
}

test('new player: all chalk outlines, hints listed', async ({ page }) => {
  await open(page, NEW);
  await expect(page.locator('[data-decor][data-state="off"]')).toHaveCount(22);
  await expect(page.locator('[data-decor][data-state="on"], [data-decor][data-state="new"]')).toHaveCount(0);
  for (const g of await page.locator('[data-decor]').all()) expect(await g.locator('rect,path,circle').count()).toBeGreaterThan(0);
  await expect(page.getByText('0 of 22 pieces')).toBeVisible();
  await expect(page.getByText('Complete Chapter 3')).toBeVisible();
  await expect(page.getByRole('img', { name: /0 of 22 pieces placed: none yet/ })).toBeVisible();
});

test('mid game: earned pieces placed once, then quiet on revisit', async ({ page }) => {
  await open(page, MID);
  // chapters 1–4, first-cut, zero-waste-10 and no rank 3 certificate? xp 600 is rank 5 → one certificate
  await expect(page.locator('[data-decor][data-state="new"]')).toHaveCount(6);
  await expect(page.getByText('7 of 22 pieces')).toBeVisible();
  const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), SEEN);
  expect(stored.ids).toHaveLength(7);
  await page.getByRole('tab', { name: 'Shop', exact: true }).click();
  await page.getByRole('tab', { name: 'My Workshop' }).click();
  await expect(page.locator('[data-decor][data-state="new"]')).toHaveCount(0);
  await expect(page.locator('[data-decor][data-state="on"]')).toHaveCount(7);
  await snap(page, 'mid-390.png');
});

test('late game, tab keyboard pattern and list statuses', async ({ page }) => {
  await open(page, LATE, { v: 1, ids: ['workbench', 'junk'] });
  await expect(page.getByText('22 of 22 pieces')).toBeVisible();
  await expect(page.locator('[data-decor][data-state="off"]')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'My Workshop' })).toHaveAttribute('aria-selected', 'true');
  await page.waitForTimeout(1000);
  await snap(page.locator('.ws-scroll'), 'late-390.png');
  await page.getByRole('tab', { name: 'My Workshop' }).press('Home');
  await expect(page.getByRole('tab', { name: 'Shop', exact: true })).toHaveAttribute('aria-selected', 'true');
});

test('reduced motion: nothing animates', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await open(page, MID);
  await expect(page.locator('[data-decor][data-state="new"]')).toHaveCount(0);
  await ctx.close();
});

for (const theme of ['workshop', 'kyoto'] as const) {
  for (const [name, vp] of [['390', { width: 390, height: 844 }], ['1280', { width: 1280, height: 800 }]] as const) {
    test(`shots ${theme} ${name}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      await open(page, save(CH.slice(0, 7), 3000, { 'first-cut': '2026-01-02', 'hoard-500': '2026-01-02' }, theme), { v: 1, ids: [] });
      await page.waitForTimeout(1200);
      await snap(page, `${theme}-${name}-mid.png`);
      await ctx.close();
    });
  }
}

const CH_SEEN = { v: 1, ids: ['workbench'] };
const SEASONS: [string, string, RegExp, string][] = [
  ['winter', '2027-01-05T14:00:00', /in winter\./, '.dc-snow'],
  ['spring', '2027-04-10T14:00:00', /in spring\./, '.dc-rain'],
  ['summer', '2027-07-10T14:00:00', /in summer\./, '.dc-sunpatch'],
  ['autumn', '2027-10-28T14:00:00', /in autumn\./, '.dc-pumpkin'],
];

for (const [name, iso, label, marker] of SEASONS) {
  for (const theme of ['workshop', 'nordic']) {
    test(`season ${name} (${theme})`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(iso));
      await open(page, save(CH, 12000, { 'first-cut': '2026-01-02' }, theme), CH_SEEN);
      await expect(page.getByRole('img', { name: label })).toBeVisible();
      await expect(page.locator(`.dc-scene ${marker}`).first()).toBeAttached();
      await expect(page.getByText(/of 22 pieces/).first()).toBeVisible();
      await page.waitForTimeout(1200);
      await snap(page.locator('.ws-scroll'), `${name}-${theme}-390.png`);
    });
  }
}

test('winter garland and evening sky', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-27T20:00:00'));
  await open(page, MID, { v: 1, ids: [] });
  await expect(page.locator('.dc-garland')).toBeAttached();
  await expect(page.locator('.dc-scene.dc-night')).toBeAttached();
  await expect(page.getByRole('img', { name: /in winter evening/ })).toBeVisible();
});

test('snowfall is a single paused-able CSS animation and stops under reduced motion', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2027-01-05T12:00:00'));
  await open(page, MID, { v: 1, ids: [] });
  expect(await page.locator('.dc-snowfall').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  await ctx.close();
});

const snowDay = async (page: Page, settings: object) => {
  await page.clock.setFixedTime(new Date('2027-01-05T12:00:00'));
  await open(page, { ...(save(CH, 12000, { 'first-cut': '2026-01-02' }) as object), settings }, CH_SEEN);
  await expect(page.locator('.dc-scene')).toBeAttached();
  return page.locator('.dc-snowfall').evaluate((e) => getComputedStyle(e).animationName);
};

test('snowfall pauses under battery saver', async ({ page }) => {
  expect(await snowDay(page, { batterySaver: 'on' })).toBe('none');
  await expect(page.locator('.dc-scene.dc-saver')).toBeAttached();
});

test('snowfall stops under the in-app Reduce motion setting', async ({ page }) => {
  expect(await snowDay(page, { motion: 'reduce' })).toBe('none');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce');
});

test('snowfall runs when neither is on', async ({ page }) => {
  expect(await snowDay(page, {})).not.toBe('none');
});
