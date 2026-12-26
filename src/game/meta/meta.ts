/**
 * Meta-progression API (wood chips, XP/rank, streaks, achievements).
 * CONTRACT used by GameScreen sessions, modes and the workshop UI; the signatures here are fixed.
 * Reward rules live in rewards.ts (pure), the shop in shop.ts, state in state.ts.
 */
import type { LevelResult } from '../engine/scoring';
import { progress } from '../progression/ProgressManager';
import { rankForXp } from './rank';
import { applyCompletion } from './rewards';
import { addHintUnlock, hintsLeft, payChipsForHint, spendHint } from './hints';
import { buy, equip, rentItem, watchForItem, type BuyResult } from './shop';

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
  /** Set when this completion was the first clear of a chapter's boss plank (bonus included in `chips`). */
  chapter: { id: string; title: string; number: number; bonus: number } | null;
  /** Streak length when it just reached a new best that is a multiple of 7, else null. */
  streakMilestone: number | null;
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
  const next = equip(progress.meta, id, Date.now());
  if (next !== progress.meta) progress.setMeta(next);
}

/** Hint unlocks left today (2 free, plus any earned from ads or bought). */
export const hintsRemaining = (): number => hintsLeft(progress.meta, today());

/** Spend a free hint unlock; false when none are left. */
export function spendFreeHint(): boolean {
  const next = spendHint(progress.meta, today());
  if (next) progress.setMeta(next);
  return !!next;
}

/** A rewarded ad was watched: grant and spend one hint unlock. */
export function grantAdHint(): void {
  const t = today();
  progress.setMeta(spendHint(addHintUnlock(progress.meta, t), t) ?? progress.meta);
}

/** Pay wood chips for one hint unlock; false when short of chips. */
export function payChipsHint(): boolean {
  const next = payChipsForHint(progress.meta, today());
  if (next) progress.setMeta(next);
  return !!next;
}

/** A rewarded ad was watched for an `ads` item: counts towards permanent ownership. */
export function recordItemAd(id: string): { watched: number; total: number; owned: boolean } | null {
  const r = watchForItem(progress.meta, id);
  if (!r) return null;
  progress.setMeta(r.meta);
  return { watched: r.watched, total: r.total, owned: r.owned };
}

/** A rewarded ad was watched for a rental item: unlock it for its `hours` and equip it. */
export function rentFromAd(id: string): boolean {
  const next = rentItem(progress.meta, id, Date.now());
  if (!next) return false;
  progress.setMeta(equip(next, id, Date.now()));
  return true;
}

/** Drop expired rentals and revert equipped rented items to the slot default. Cheap; call on start, resume and Workshop open. */
export { refreshRentals, setAdsConsent } from './account';
