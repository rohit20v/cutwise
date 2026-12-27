import type { Rewards } from '../../../game/meta/meta';
import { progress } from '../../../game/progression/ProgressManager';

/**
 * Pays a flat chip amount for modes with their own economy (Zen, Weekly boss). No XP, streak or
 * achievements. The sheet shows what was paid; null when nothing is due.
 */
export function awardChips(chips: number): Rewards | null {
  if (chips <= 0) return null;
  const m = progress.meta;
  progress.setMeta({ ...m, chips: Math.min(1e9, m.chips + chips), earned: Math.min(1e9, m.earned + chips) });
  return { chips, xp: 0, rankUp: null, streak: m.streak, streakBonus: 0, chapter: null, streakMilestone: null, achievements: [], chipMult: 1, brokenStreak: 0 };
}
