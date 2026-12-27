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
import type { BoosterId } from '../boosters/ids';
import { rollWheel, type Prize, type PrizeClass } from '../boosters/loot';
import { applyPrize, chargeHappy, chargeWheel, happyActive, rentableThemes, restoreStreak, spendChips, takeBooster } from './bonus';
import { titleUnlocked } from './titles';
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
  /** Cuts that landed on the music's beat (rhythm bonus). */
  onBeat?: number;
  maxCombo: number;
  /** Seconds from level start to solve. */
  seconds: number;
  /** Hand turns and undo presses this attempt (Master Craftsman stamps). */
  rotations: number;
  undos: number;
  /** Golden Saw was used this attempt: chips and XP ×2. */
  golden?: boolean;
  /** Happy Hour is running (set by `onLevelComplete`): chips ×2. */
  happyHour?: boolean;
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
  /** Chip multiplier applied to this completion's own chips (not the chapter bonus or stamp) (Golden Saw / Happy Hour, capped at ×3). 1 = none. */
  chipMult: number;
  /** Chips in `chips` that the multiplier did not touch (chapter bonus, stamp reward). */
  flatChips?: number;
  /** Length of the 3-star streak this completion just broke (≥ 3), else 0. Drives the Streak Keeper offer. */
  brokenStreak: number;
  /** The level's Master Craftsman stamp (campaign levels only): `earned` just now, `done` before, `open` = goal still to meet. */
  stamp?: { goal: string; status: 'earned' | 'done' | 'open'; chips: number } | null;
}

/** Local calendar date, YYYY-MM-DD. */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Record a completion and grant rewards. */
export function onLevelComplete(ctx: CompletionContext): Rewards {
  const { meta, rewards } = applyCompletion(progress.meta, { ...ctx, happyHour: happyActive(progress.meta, Date.now()) }, today());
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

// ---- Booster economy (see bonus.ts for the rules)

/** Pay wood chips for a booster-economy action; false when short (nothing is spent). */
export function payChips(n: number): boolean {
  const next = spendChips(progress.meta, n);
  if (next) progress.setMeta(next);
  return !!next;
}

/** Add a prize (crate, wheel) to the save. */
export function grantPrize(prize: Prize): void {
  progress.setMeta(applyPrize(progress.meta, prize, Date.now()));
}

/** Theme ids a prize rental could pick right now. */
export const rentablePrizeThemes = (): string[] => rentableThemes(progress.meta);

/** Take one booster from the stash; false when there is none. */
export function takeFromStash(id: BoosterId): boolean {
  const next = takeBooster(progress.meta, id);
  if (next) progress.setMeta(next);
  return !!next;
}

/** Streak Keeper: restore a streak of `n` that the last solve just broke. */
export function keepStreak(n: number): void {
  progress.setMeta(restoreStreak(progress.meta, n));
}

/** Wheel progress after one charge: still charging, or the spin result (already granted). Null while locked. */
export type WheelCharge = { spin: false; charges: number } | { spin: true; prize: Prize; cls: PrizeClass };

/** Add a wheel charge; the third spins the wheel, grants the prize and locks the wheel for an hour. */
export function chargeWheelOnce(): WheelCharge | null {
  const now = Date.now();
  const r = chargeWheel(progress.meta, now);
  if (!r) return null;
  if (!r.spin) {
    progress.setMeta(r.meta);
    return { spin: false, charges: r.meta.wheel.charges };
  }
  const won = rollWheel(Math.random, rentableThemes(r.meta));
  progress.setMeta(applyPrize(r.meta, won.prize, now));
  return { spin: true, ...won };
}

/** Add a Happy Hour charge; the third starts 30 minutes of double chips. Null during the cooldown. */
export function chargeHappyOnce(): { activated: boolean; charges: number } | null {
  const r = chargeHappy(progress.meta, Date.now());
  if (!r) return null;
  progress.setMeta(r.meta);
  return { activated: r.activated, charges: r.meta.happy.charges };
}

/** Equip a title (or '' for none); ignored unless it is unlocked. */
export function equipTitle(id: string): void {
  if (id !== progress.meta.title && (id === '' || titleUnlocked(progress.meta, id))) progress.setMeta({ ...progress.meta, title: id });
}

/** Per-attempt booster state and the Par Shield settlement (re-exported so the session reaches them through this lazy module). */
export { attemptOf, settle } from '../boosters/attempt';
