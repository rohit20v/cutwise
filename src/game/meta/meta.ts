/**
 * Meta-progression API (wood chips, XP/rank, streaks, achievements).
 * CONTRACT used by GameScreen sessions, modes and the workshop UI; the signatures here are fixed.
 * Reward rules live in rewards.ts (pure), the shop in shop.ts, state in state.ts.
 */
import type { LevelResult } from '../engine/scoring';
import { progress } from '../progression/ProgressManager';
import { rankForXp } from './rank';
import { applyCompletion } from './rewards';
import { buy, equip, type BuyResult } from './shop';

export type PlayMode = 'campaign' | 'commission' | 'timeattack' | 'rush' | 'custom';

export interface CompletionContext {
  /** Campaign/log level id, or a synthetic id for generated/custom levels. */
  levelId: string;
  mode: PlayMode;
  result: LevelResult;
  /** Highest hint step used (0 = none). */
  hintsUsed: number;
  perfectCuts: number;
  maxCombo: number;
  /** Seconds from level start to solve. */
  seconds: number;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
}

export interface Rewards {
  chips: number;
  xp: number;
  /** Set when this completion raised the workshop rank. */
  rankUp: { from: number; to: number } | null;
  /** Current streak of consecutive 3-star completions (after this one). */
  streak: number;
  /** Extra chips from the streak (already included in `chips`). */
  streakBonus: number;
  /** Achievements unlocked by this completion. */
  achievements: Achievement[];
}

/** Local calendar date, YYYY-MM-DD. */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Record a completion and grant rewards. */
export function onLevelComplete(ctx: CompletionContext): Rewards {
  const { meta, rewards } = applyCompletion(progress.meta, ctx, today());
  if (meta !== progress.meta) progress.setMeta(meta);
  return rewards;
}

/** Consecutive 3-star completions so far. */
export function currentStreak(): number {
  return progress.meta.streak;
}

/** Current workshop rank (1-based). Gates tools and tracks. */
export function currentRank(): number {
  return rankForXp(progress.meta.xp);
}

/** Buy (and equip) a shop item with chips. */
export function buyItem(id: string): BuyResult {
  const r = buy(progress.meta, id, today());
  if (r.ok) progress.setMeta(r.meta);
  return r;
}

/** Equip an owned item. */
export function equipItem(id: string): void {
  const next = equip(progress.meta, id);
  if (next !== progress.meta) progress.setMeta(next);
}
