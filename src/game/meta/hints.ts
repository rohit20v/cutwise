/** Daily hint allowance (pure). One "hint unlock" covers every hint step of one level attempt. */
import type { MetaState } from './state';

export const FREE_HINTS_PER_DAY = 2;
/** Wood chips for one hint unlock when no rewarded ad can be shown. */
export const HINT_CHIP_COST = 25;

/** Allowance for `today`; a new local day starts from zero used/extra. */
const forDay = (meta: MetaState, today: string) => (meta.hints.day === today ? meta.hints : { day: today, used: 0, extra: 0 });

/** Hint unlocks still available today. */
export const hintsLeft = (meta: MetaState, today: string): number => {
  const h = forDay(meta, today);
  return Math.max(0, FREE_HINTS_PER_DAY + h.extra - h.used);
};

/** Spend one unlock, or null when none are left. */
export function spendHint(meta: MetaState, today: string): MetaState | null {
  if (hintsLeft(meta, today) < 1) return null;
  const h = forDay(meta, today);
  return { ...meta, hints: { ...h, used: h.used + 1 } };
}

/** Add one unlock to today's allowance (after a rewarded ad or a chip payment). */
export function addHintUnlock(meta: MetaState, today: string): MetaState {
  const h = forDay(meta, today);
  return { ...meta, hints: { ...h, extra: h.extra + 1 } };
}

/** Pay chips for one unlock (added and spent in one step). Null when short of chips. */
export function payChipsForHint(meta: MetaState, today: string): MetaState | null {
  if (meta.chips < HINT_CHIP_COST) return null;
  return spendHint(addHintUnlock({ ...meta, chips: meta.chips - HINT_CHIP_COST }, today), today);
}
