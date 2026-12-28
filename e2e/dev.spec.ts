import { expect, test } from '@playwright/test';

test('?unlockall (dev only) opens every level without changing saved progress', async ({ page }) => {
  await page.goto('/?unlockall');
  await page.getByRole('button', { name: 'All levels' }).click();
  await expect(page.getByRole('button', { name: /^Level 130, / })).toBeEnabled();
  await expect(page.getByRole('button', { name: /^Level \d+, .*locked$/ })).toHaveCount(0);
  const saved = await page.evaluate(() => localStorage.getItem('cutwise.progress.v1'));
  expect(saved === null || !JSON.parse(saved).levels?.['c13-boss']).toBe(true);
});

test('without the switch, later levels stay locked', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'All levels' }).click();
  await expect(page.getByRole('button', { name: /^Level 130, .*locked$/ })).toBeDisabled();
});
