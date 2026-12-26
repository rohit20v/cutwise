import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';

/** Design-review screenshots, off by default: `SHOTS=/tmp/cutwise-shots npx playwright test`. */
export const SHOTS_DIR = process.env.SHOTS;

export function shotPath(name: string): string | undefined {
  if (!SHOTS_DIR) return undefined;
  mkdirSync(SHOTS_DIR, { recursive: true });
  return join(SHOTS_DIR, name);
}

export async function snap(target: Page | Locator, name: string): Promise<void> {
  const path = shotPath(name);
  if (path) await target.screenshot({ path });
}
