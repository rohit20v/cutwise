import { test, expect } from '@playwright/test';
import { snap } from './shots';

/** A lazy screen chunk that fails to load (offline, or gone after a deploy) shows a fallback, not a blank app. */

const CHUNK = /WorkshopScreen/;

test('a failed screen chunk shows an accessible fallback; Retry recovers, Home leaves', async ({ page }) => {
  let blocked = true;
  await page.route(CHUNK, (route) => (blocked ? route.abort('failed') : route.continue()));
  await page.goto('/');
  await page.getByRole('button', { name: /^Workshop/ }).first().click();

  const alert = page.getByRole('alert').filter({ hasText: 'Couldn’t load this screen' });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Check your connection.');
  await expect(page.getByRole('heading', { name: 'Couldn’t load this screen', level: 1 })).toBeFocused();
  await snap(page, 'load-error-fallback.png');

  // Back online: Retry reloads (a browser never re-fetches a failed dynamic import), landing on a working Home.
  blocked = false;
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(alert).toHaveCount(0);
  await page.getByRole('button', { name: /^Workshop/ }).first().click();
  await expect(page.getByRole('tab', { name: 'My Workshop' })).toBeVisible();
});

test('Home from the fallback returns to a working Home', async ({ page }) => {
  await page.route(CHUNK, (route) => route.abort('failed'));
  await page.goto('/');
  await page.getByRole('button', { name: /^Workshop/ }).first().click();
  await expect(page.getByRole('alert').filter({ hasText: 'Couldn’t load this screen' })).toBeVisible();
  await page.getByRole('button', { name: 'Home' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  // The app still navigates elsewhere.
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
});

test('the Settings chunk is lazy: Home loads without it', async ({ page }) => {
  const seen: string[] = [];
  page.on('request', (r) => /SettingsScreen/.test(r.url()) && seen.push(r.url()));
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(seen).toEqual([]);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
  expect(seen.length).toBeGreaterThan(0);
});
