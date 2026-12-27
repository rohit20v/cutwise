import { test as base, expect, type Page } from '@playwright/test';
import { snap } from './shots';

/** Battery saver (Settings → Performance) and the close-call moment on the completion sheet. */

type Pt = [number, number];
type DebugWindow = Window & { __cutwise?: { engine: { level: { id: string } }; renderer: { boardToScreen(p: Pt): Pt } } };

const PROGRESS_KEY = 'cutwise.progress.v1';
const done = { completed: true, stars: 3, bestCuts: 1, bestScore: 900, bestWastePct: 0, plays: 1 };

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

/** A controllable Battery Status API: `window.__battery.set(level, charging)` fires the events. */
async function mockBattery(page: Page, level: number, charging = false) {
  await page.addInitScript(
    ([l, c]) => {
      const b = Object.assign(new EventTarget(), { level: l, charging: c });
      (navigator as unknown as { getBattery: () => Promise<unknown> }).getBattery = () => Promise.resolve(b);
      (window as unknown as { __battery: unknown }).__battery = {
        set(level: number, charging: boolean) {
          b.level = level;
          b.charging = charging;
          b.dispatchEvent(new Event('levelchange'));
          b.dispatchEvent(new Event('chargingchange'));
        },
      };
    },
    [level, charging] as const,
  );
}

const setBattery = (page: Page, level: number, charging: boolean) =>
  page.evaluate(([l, c]) => (window as unknown as { __battery: { set(l: number, c: boolean): void } }).__battery.set(l, c), [level, charging] as const);

async function openSettings(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings' }).click();
}

test('Auto follows the battery; On and Off override; the choice persists', async ({ page, errors }) => {
  void errors;
  await mockBattery(page, 0.8);
  await openSettings(page);
  const group = page.getByRole('radiogroup', { name: 'Battery saver' });
  await expect(group.getByRole('radio', { name: /^Auto/ })).toHaveAttribute('aria-checked', 'true');
  const note = page.getByText('Music paused to save battery');
  await expect(note).toHaveCount(0);
  await snap(page.locator('.settings-page'), `power-settings-ok-${test.info().project.name}.png`);

  await setBattery(page, 0.15, false);
  await expect(note).toBeVisible();
  await snap(page.locator('.settings-page'), `power-settings-low-${test.info().project.name}.png`);
  await setBattery(page, 0.15, true); // plugged in
  await expect(note).toHaveCount(0);

  await group.getByRole('radio', { name: /^On/ }).click();
  await expect(note).toBeVisible();
  await group.getByRole('radio', { name: /^Off/ }).click();
  await setBattery(page, 0.05, false);
  await expect(note).toHaveCount(0);

  const box = await group.getByRole('radio', { name: /^On/ }).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await group.getByRole('radio', { name: /^On/ }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Battery saver' }).getByRole('radio', { name: /^On/ })).toHaveAttribute('aria-checked', 'true');
});

test('arrow keys move through the options; no battery API is fine', async ({ page, errors }) => {
  void errors;
  await openSettings(page);
  const group = page.getByRole('radiogroup', { name: 'Battery saver' });
  await group.getByRole('radio', { name: /^Auto/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(group.getByRole('radio', { name: /^On/ })).toBeFocused();
  await expect(group.getByRole('radio', { name: /^On/ })).toHaveAttribute('aria-checked', 'true');
});

test('Home and End jump to the first and last option', async ({ page, errors }) => {
  void errors;
  await openSettings(page);
  const group = page.getByRole('radiogroup', { name: 'Battery saver' });
  await group.getByRole('radio', { name: /^On/ }).click();
  await page.keyboard.press('End');
  await expect(group.getByRole('radio', { name: /^Off/ })).toBeFocused();
  await expect(group.getByRole('radio', { name: /^Off/ })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Home');
  await expect(group.getByRole('radio', { name: /^Auto/ })).toBeFocused();
});

test('at 320 px the three battery-saver cards stack in one column', async ({ page, errors }) => {
  void errors;
  await page.setViewportSize({ width: 320, height: 640 });
  await openSettings(page);
  const radios = page.getByRole('radiogroup', { name: 'Battery saver' }).getByRole('radio');
  const [a, b] = await Promise.all([radios.nth(0).boundingBox(), radios.nth(1).boundingBox()]);
  expect(Math.abs(a!.x - b!.x)).toBeLessThan(2);
  expect(b!.y).toBeGreaterThan(a!.y);
  await page.getByRole('radiogroup', { name: 'Motion' }).scrollIntoViewIfNeeded();
  await snap(page.locator('.settings-page'), 'settings-320-top.png');
  await page.getByRole('radiogroup', { name: 'Battery saver' }).scrollIntoViewIfNeeded();
  await snap(page, 'settings-320-saver.png');
  await page.getByRole('radiogroup', { name: 'Motion' }).scrollIntoViewIfNeeded();
  await snap(page, 'settings-320-motion.png');
});

test('Auto battery saver silencing the music is announced once on Home, and can be dismissed', async ({ page, errors }) => {
  void errors;
  await mockBattery(page, 0.1);
  await page.goto('/');
  const note = page.getByText('Battery saver is on: music paused');
  await expect(note).toBeVisible();
  await expect(page.locator('.saver-note')).toHaveAttribute('role', 'status');
  await snap(page, 'saver-note-home.png');
  await page.getByRole('button', { name: 'Dismiss battery saver note' }).click();
  await expect(note).toHaveCount(0);
  // Not repeated when coming back to Home in the same session.
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(note).toHaveCount(0);
});

test('choosing "On" yourself does not trigger the note', async ({ page, errors }) => {
  void errors;
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [PROGRESS_KEY, JSON.stringify({ version: 1, levels: {}, settings: { batterySaver: 'on' } })]);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await expect(page.getByText('Battery saver is on: music paused')).toHaveCount(0);
});

test('close call: a normal flawless solve is not a close call (zero waste is guaranteed there)', async ({ page, errors }) => {
  void errors;
  const levels = Object.fromEntries(['first-cut', 'stack', 'turn', 'slant'].map((id) => [id, done]));
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [PROGRESS_KEY, JSON.stringify({ version: 1, levels, settings: {} })]);
  await page.goto('/');
  await page.getByRole('button', { name: /^Continue/ }).click();
  await page.waitForFunction(() => (window as DebugWindow).__cutwise?.engine.level.id === 'three-strips');
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  const toScreen = (p: Pt) => page.evaluate((pt) => (window as DebugWindow).__cutwise!.renderer.boardToScreen(pt), p);
  const drag = async (from: Pt, to: Pt, steps = 12) => {
    const [a, b] = await Promise.all([toScreen(from), toScreen(to)]);
    await page.mouse.move(a[0], a[1]);
    await page.mouse.down();
    await page.mouse.move(b[0], b[1], { steps });
    await page.mouse.up();
  };
  await drag([4.5, 13], [4.5, 17]);
  await drag([7.5, 13], [7.5, 17]);
  await page.getByRole('button', { name: /Move/ }).click();
  await drag([3, 15], [6, 2.5], 20);
  await drag([6, 15], [6, 4.5], 20);
  await drag([9, 15], [6, 6.5], 20);
  const dialog = page.getByRole('dialog', { name: 'Level complete' });
  await expect(dialog).toBeVisible();
  await page.waitForTimeout(1500); // moments have had time to appear
  await expect(dialog.getByText(/Close call/)).toHaveCount(0);
});
