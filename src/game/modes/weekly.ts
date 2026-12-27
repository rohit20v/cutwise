/**
 * Weekly Boss Plank: one brutal generated level per ISO week, the same for every player (seeded by
 * the week id, no network). Pure helpers: week ids, the level, records and payouts.
 */
import { generatePuzzle, isFallback, type Generated } from './generator';

/** ISO year × 100 + ISO week, e.g. 202652. */
export type WeekId = number;

export interface WeekInfo {
  id: WeekId;
  year: number;
  week: number;
  /** Start of the next ISO week (Monday 00:00, local time). */
  endsAt: Date;
}

/** ISO 8601 week of a local calendar date (week 1 holds the year's first Thursday). */
export function weekOf(date: Date): WeekInfo {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dow = (day.getDay() + 6) % 7; // Monday = 0
  const thursday = new Date(day.getFullYear(), day.getMonth(), day.getDate() - dow + 3);
  const year = thursday.getFullYear();
  const jan1 = new Date(year, 0, 1);
  const week = 1 + Math.floor((Math.round((thursday.getTime() - jan1.getTime()) / 864e5)) / 7);
  const endsAt = new Date(day.getFullYear(), day.getMonth(), day.getDate() - dow + 7);
  return { id: year * 100 + week, year, week, endsAt };
}

/** Whole days left, counting today: 1 on the last day. */
export function daysLeft(info: WeekInfo, now: Date): number {
  return Math.max(1, Math.ceil((info.endsAt.getTime() - now.getTime()) / 864e5));
}

export const weekLabel = (id: WeekId) => `Week ${id % 100}`;
export const validWeekId = (id: number) => Number.isInteger(id) && id >= 200001 && id <= 999953 && id % 100 >= 1 && id % 100 <= 53;

export const WEEKLY_CUTS = 4;
const SALT_TRIES = 12;

/**
 * The week's plank: a zero-waste rebuild from four cuts with every rotation allowed (par 4),
 * where the normal campaign curve tops out at three. Deterministic per week id. Rare seeds the
 * generator cannot satisfy move on to the next salt, so the built-in fallback is never served.
 */
export function makeWeekly(id: WeekId): Generated {
  let last: Generated | null = null;
  for (let salt = 0; salt < SALT_TRIES; salt++) {
    const seed = (Math.imul(id, 0x9e3779b1) + Math.imul(salt, 0x85ebca6b)) >>> 0;
    const g = generatePuzzle(seed, 10, { recipe: 'rearrange', cuts: WEEKLY_CUTS, name: 'Boss plank', id: `weekly-${id}` });
    last = g;
    if (!isFallback(g)) return g;
  }
  return last!;
}

export interface WeekRecord {
  week: WeekId;
  /** 0 = played, not cleared. */
  stars: 0 | 1 | 2 | 3;
  cuts: number;
  score: number;
  /** Chips already paid this week: bit 1 = first clear, bit 2 = three stars. */
  paid: number;
}

export const CLEAR_CHIPS = 20;
export const THREE_STAR_CHIPS = 30;

/** Better result: more stars, then fewer cuts, then higher score. */
export const isBetter = (a: { stars: number; cuts: number; score: number }, b: { stars: number; cuts: number; score: number }) =>
  a.stars !== b.stars ? a.stars > b.stars : a.cuts !== b.cuts ? a.cuts < b.cuts : a.score > b.score;

/** Merges a clear into the week's record; pays each reward at most once per week. */
export function applyClear(prev: WeekRecord | undefined, week: WeekId, r: { stars: 1 | 2 | 3; cuts: number; score: number }): { record: WeekRecord; chips: number; newBest: boolean } {
  const paid = prev?.paid ?? 0;
  const gained = (paid & 1 ? 0 : 1) | (r.stars === 3 && !(paid & 2) ? 2 : 0);
  const chips = (gained & 1 ? CLEAR_CHIPS : 0) + (gained & 2 ? THREE_STAR_CHIPS : 0);
  const newBest = !prev || prev.stars === 0 || isBetter(r, prev);
  const best = newBest ? r : prev!;
  return { record: { week, stars: best.stars, cuts: best.cuts, score: best.score, paid: paid | gained }, chips, newBest };
}
