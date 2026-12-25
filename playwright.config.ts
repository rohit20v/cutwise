import { chromium, defineConfig, devices } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PORT = 5173;

/**
 * Use Playwright's bundled Chromium when it is installed. Otherwise fall back to any
 * Chromium build already in the local cache (e.g. after a Playwright upgrade, before
 * `npx playwright install` has been run), or to PW_CHROMIUM_PATH if set.
 */
function chromiumExecutable(): string | undefined {
  if (process.env.PW_CHROMIUM_PATH) return process.env.PW_CHROMIUM_PATH;
  try {
    if (existsSync(chromium.executablePath())) return undefined;
  } catch {
    /* fall through */
  }
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), 'Library/Caches/ms-playwright');
  if (!existsSync(cache)) return undefined;
  const candidates = readdirSync(cache)
    .filter((d) => d.startsWith('chromium_headless_shell-') || d.startsWith('chromium-'))
    .sort()
    .reverse()
    .flatMap((d) => [
      join(cache, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell'),
      join(cache, d, 'chrome-headless-shell-mac-x64/chrome-headless-shell'),
      join(cache, d, 'chrome-headless-shell-linux64/chrome-headless-shell'),
      join(cache, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
      join(cache, d, 'chrome-mac/Chromium.app/Contents/MacOS/Chromium'),
      join(cache, d, 'chrome-linux/chrome'),
    ]);
  return candidates.find((p) => existsSync(p));
}

const executablePath = chromiumExecutable();
const launchOptions = executablePath ? { executablePath } : {};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 60_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // Mobile Chromium with touch (hasTouch, isMobile).
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, launchOptions } },
  ],
  webServer: {
    // --bypass-lock: allow running alongside another dev server for this project (e.g. a manual `npm run dev`).
    command: `npm run dev -- --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
