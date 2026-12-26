/**
 * Meta-progression API (wood chips, XP/rank, streaks, achievements).
 * CONTRACT used by GameScreen sessions, modes and the workshop UI. The meta agent implements it;
 * the signatures here are fixed.
 */
import type { LevelResult } from '../engine/scoring';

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

/** Record a completion and grant rewards. */
export function onLevelComplete(_ctx: CompletionContext): Rewards {
  return { chips: 0, xp: 0, rankUp: null, streak: 0, streakBonus: 0, achievements: [] };
}

/** Current workshop rank (1-based). Gates tools and tracks. */
export function currentRank(): number {
  return 1;
}
