import { test, expect, type Page } from '@playwright/test';
import { shotPath } from './shots';
import { writeFileSync } from 'node:fs';

type Pt = [number, number];
type W = Window & {
  __cutwise?: { engine: { level: { id: string; name: string; target: Pt[][] }; pieces: { shape: Pt[]; transform: object; material: string }[]; result: unknown; solved: boolean }; renderer: { boardToScreen(p: Pt): Pt } };
};

async function solveLevelOne(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /^Start/ }).click();
  await page.waitForFunction(() => (window as W).__cutwise?.engine.level.id === 'first-cut');
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  const drag = async (a: Pt, b: Pt, steps: number) => {
    const sa = await page.evaluate((p) => (window as W).__cutwise!.renderer.boardToScreen(p), a);
    const sb = await page.evaluate((p) => (window as W).__cutwise!.renderer.boardToScreen(p), b);
    await page.mouse.move(sa[0], sa[1]);
    await page.mouse.down();
    await page.mouse.move(sb[0], sb[1], { steps });
    await page.mouse.up();
  };
  await drag([6, 12], [6, 16], 12);
  await expect.poll(() => page.evaluate(() => (window as W).__cutwise!.engine.pieces.length)).toBe(2);
  await page.getByRole('button', { name: /Move/ }).click();
  await drag([4.5, 14], [6, 5], 20);
  await expect.poll(() => page.evaluate(() => (window as W).__cutwise!.engine.solved)).toBe(true);
}

/** Runs in the page: builds CardInfo from the live engine. */
const stashInfo = (page: Page) =>
  page.evaluate(() => {
    const e = (window as W).__cutwise!.engine;
    (window as unknown as { __info: unknown }).__info = {
      label: 'Level 1',
      levelName: e.level.name,
      target: e.level.target,
      pieces: e.pieces.map((p) => ({ shape: p.shape, transform: { ...p.transform }, material: p.material })),
      result: e.result,
    };
  });

test('renders a 1080x1350 PNG card in two themes', async ({ page }) => {
  await solveLevelOne(page);
  await stashInfo(page);
  for (const theme of ['workshop', 'nordic']) {
    const b64 = await page.evaluate(
      async (id) => {
        document.documentElement.dataset.theme = id;
        const { applyTheme } = await import(/* @vite-ignore */ '/src/game/themes/themes.ts' as string);
        applyTheme(id);
        const { renderCard } = await import(/* @vite-ignore */ '/src/game/share/card.ts' as string);
        const blob = await renderCard((window as unknown as { __info: never }).__info);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const bmp = await createImageBitmap(blob);
        let s = '';
        bytes.forEach((v) => (s += String.fromCharCode(v)));
        return { data: btoa(s), w: bmp.width, h: bmp.height, size: bytes.length, type: blob.type };
      },
      theme,
    );
    expect(b64.type).toBe('image/png');
    expect([b64.w, b64.h]).toEqual([1080, 1350]);
    expect(b64.size).toBeGreaterThan(10_000);
    const out = shotPath(`share-card-${theme}.png`);
    if (out) writeFileSync(out, Buffer.from(b64.data, 'base64'));
  }
});

test('shareResult passes the PNG file to navigator.share; cancel and fallback handled', async ({ page }) => {
  await solveLevelOne(page);
  await stashInfo(page);
  const out = await page.evaluate(async () => {
    const info = (window as unknown as { __info: never }).__info;
    const { shareResult } = await import(/* @vite-ignore */ '/src/game/share/share.ts' as string);
    const calls: { name: string; type: string; size: number; text?: string }[] = [];
    let mode: 'ok' | 'abort' = 'ok';
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (d: ShareData) => {
        const f = d.files![0];
        calls.push({ name: f.name, type: f.type, size: f.size, text: d.text });
        if (mode === 'abort') throw new DOMException('x', 'AbortError');
      },
    });
    const shared = await shareResult(info);
    mode = 'abort';
    const cancelled = await shareResult(info);
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
    let downloaded = 0;
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) downloaded++;
    };
    const fallback = await shareResult(info);
    HTMLAnchorElement.prototype.click = orig;
    return { shared, cancelled, fallback, downloaded, calls };
  });
  expect(out.shared).toBe('shared');
  expect(out.cancelled).toBe('cancelled');
  expect(out.fallback).toBe('downloaded');
  expect(out.downloaded).toBe(1);
  expect(out.calls[0]).toMatchObject({ name: 'cutwise-level-1.png', type: 'image/png', text: 'I cut Level 1 in 1 cut — 3★. Cut smart. Waste less.' });
  expect(out.calls[0].size).toBeGreaterThan(10_000);
});
