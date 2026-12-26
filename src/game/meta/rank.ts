/** Workshop rank: XP thresholds, titles and what each rank unlocks. Pure. */
import { TOOL_INFO } from '../engine/tools';
import { requiredRank, WORKSHOP_LEVELS } from '../levels/levelRegistry';
import { CATALOG } from './catalog';

export const MAX_RANK = 20;

export const RANK_TITLES: readonly string[] = [
  'Sweeper', 'Apprentice', 'Sawyer', 'Joiner', 'Carver',
  'Turner', 'Cabinetmaker', 'Wright', 'Journeyman', 'Craftsman',
  'Finisher', 'Inlayer', 'Marquetarian', 'Luthier', 'Master joiner',
  'Foreman', 'Master carver', 'Master', 'Guild master', 'Grand master',
];

/** Total XP at which `rank` is reached: 0, 50, 150, 305, 460, … (gentle power curve). */
export function rankXp(rank: number): number {
  return rank <= 1 ? 0 : 5 * Math.round(10 * (rank - 1) ** 1.6);
}

export function rankForXp(xp: number): number {
  let r = 1;
  while (r < MAX_RANK && xp >= rankXp(r + 1)) r++;
  return r;
}

export interface RankProgress {
  rank: number;
  title: string;
  /** XP earned within this rank, and the XP this rank spans (0 at max rank). */
  into: number;
  span: number;
}

export function rankProgress(xp: number): RankProgress {
  const rank = rankForXp(xp);
  const span = rank >= MAX_RANK ? 0 : rankXp(rank + 1) - rankXp(rank);
  return { rank, title: RANK_TITLES[rank - 1], into: span ? xp - rankXp(rank) : 0, span };
}

/** Human-readable unlocks that arrive at `rank`. */
export function unlocksAtRank(rank: number): string[] {
  const out: string[] = [];
  for (const t of Object.values(TOOL_INFO)) if (t.rank === rank && rank > 1) out.push(`${t.label} tool`);
  if (rank === 3) out.push('Workshop Rules track');
  for (const i of CATALOG) if (i.rank === rank && i.price > 0) out.push(i.name);
  return out;
}

/** Unlocks of every rank in (from, to], e.g. after a rank-up that skipped a level. */
export function unlocksBetween(from: number, to: number): string[] {
  const out: string[] = [];
  for (let r = from + 1; r <= to; r++) out.push(...unlocksAtRank(r));
  return out;
}

export type TrackId = 'campaign' | 'logs' | 'workshop';

/** Ranks at which Workshop Rules opens up: the track itself, then each tool a level there needs. */
const WORKSHOP_TIERS: readonly number[] = [...new Set(WORKSHOP_LEVELS.map(requiredRank))].sort((a, b) => a - b);

/** How many Workshop Rules tiers `rank` has reached. */
export const workshopTiers = (rank: number): number => WORKSHOP_TIERS.filter((t) => t <= rank).length;

/** Whether ranking up from `from` to `to` opens new Workshop Rules levels. */
export const opensWorkshop = (from: number, to: number): boolean => WORKSHOP_TIERS.some((t) => t > from && t <= to);
