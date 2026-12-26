/** Pure helpers for the share card: geometry fitting and text. No DOM, safe for unit tests. */
import type { Point } from '../geometry/types';

export const CARD_W = 1080;
export const CARD_H = 1350;

/**
 * Optional link appended to the share text (e.g. the store listing). Leave empty until the app
 * has a public page; when empty nothing is added to the message.
 */
export const SHARE_URL = '';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function boundsOf(polys: readonly (readonly Point[])[]): Rect | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const poly of polys) {
    for (const [x, y] of poly) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** Uniform scale + offset that centres `content` inside `box` (minus `pad`), never exceeding `maxScale`. */
export function fitRect(content: Rect, box: Rect, pad: number, maxScale = Infinity): { scale: number; ox: number; oy: number } {
  const aw = Math.max(1, box.w - pad * 2);
  const ah = Math.max(1, box.h - pad * 2);
  const scale = Math.min(maxScale, aw / Math.max(content.w, 1e-6), ah / Math.max(content.h, 1e-6));
  return {
    scale,
    ox: box.x + (box.w - content.w * scale) / 2 - content.x * scale,
    oy: box.y + (box.h - content.h * scale) / 2 - content.y * scale,
  };
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function shareText(label: string, cuts: number, stars: number, underPar: boolean, url: string = SHARE_URL): string {
  const base = `I cut ${label} in ${plural(cuts, 'cut')} — ${stars}★${underPar ? ', under par' : ''}. Cut smart. Waste less.`;
  return url ? `${base} ${url}` : base;
}

export function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'level'
  );
}

export function shareFileName(label: string): string {
  return `cutwise-${slug(label)}.png`;
}

export const percent = (v: number) => `${Math.round(v * 100)}%`;
