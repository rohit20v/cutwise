/**
 * Colour-safe board: a tiny store (get / set / subscribe) the renderer reads, so React is never
 * involved per frame. Persisted under its own localStorage key, off by default.
 * Stored as 1/0 like the other accessibility preferences; anything else reads as off.
 */
import { loadJson, saveJson } from '../util/sanitize';

export const COLOR_SAFE_KEY = 'cutwise.a11y.colorSafe';
const listeners = new Set<(on: boolean) => void>();
let cache: boolean | null = null;

const read = (): boolean => loadJson(COLOR_SAFE_KEY, 8) === 1;

export function getColorSafe(): boolean {
  return (cache ??= read());
}

export function setColorSafe(on: boolean): void {
  cache = on === true;
  saveJson(COLOR_SAFE_KEY, cache ? 1 : 0); // no-op if storage is unavailable
  for (const l of listeners) l(cache);
}

export function subscribeColorSafe(fn: (on: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Colour-blind-safe (Okabe-Ito) accents used instead of red/green/theme hues in this mode. */
export const SAFE = {
  fitted: 0x56b4e9, // sky blue
  select: 0xf0e442, // yellow
  accent: 0xe69f00, // orange
  solvedFill: 0x1f4f73,
  solvedLine: 0x9fd6f5,
  ink: 0x101010,
  paper: 0xffffff,
} as const;
