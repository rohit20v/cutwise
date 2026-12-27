/**
 * Pure rules for the booster economy: stash, bonus wheel, Happy Hour, chip spending and prizes.
 * (Persistence lives in meta.ts; the sanitiser in state.ts.)
 */
import { BONUS_CHARGES, HAPPY_COOLDOWN_MS, HAPPY_MS, MAX_STASH, PRIZE_RENTAL_MS, WHEEL_LOCK_MS, type BoosterId } from '../boosters/ids';
import type { Prize } from '../boosters/loot';
import { CATALOG } from './catalog';
import { rankForXp } from './rank';
import type { MetaState } from './state';

const MAX_CHIPS = 1e9;

export const wheelLocked = (m: MetaState, now: number): boolean => m.wheel.readyAt > now;
export const happyActive = (m: MetaState, now: number): boolean => m.happy.until > now;
export const happyCoolingDown = (m: MetaState, now: number): boolean => m.happy.readyAt > now;

/** Spend chips; null when short. */
export function spendChips(m: MetaState, n: number): MetaState | null {
  return m.chips < n ? null : { ...m, chips: m.chips - n };
}

/** One wheel charge. Null while locked. `spin` is true on the last charge: the wheel resets and locks for an hour. */
export function chargeWheel(m: MetaState, now: number): { meta: MetaState; spin: boolean } | null {
  if (wheelLocked(m, now)) return null;
  const charges = m.wheel.charges + 1;
  if (charges < BONUS_CHARGES) return { meta: { ...m, wheel: { ...m.wheel, charges } }, spin: false };
  return { meta: { ...m, wheel: { charges: 0, readyAt: now + WHEEL_LOCK_MS } }, spin: true };
}

/** One Happy Hour charge. Null during the cooldown. The last charge starts 30 minutes of double chips. */
export function chargeHappy(m: MetaState, now: number): { meta: MetaState; activated: boolean } | null {
  if (happyCoolingDown(m, now)) return null;
  const charges = m.happy.charges + 1;
  if (charges < BONUS_CHARGES) return { meta: { ...m, happy: { ...m.happy, charges } }, activated: false };
  return { meta: { ...m, happy: { charges: 0, until: now + HAPPY_MS, readyAt: now + HAPPY_COOLDOWN_MS } }, activated: true };
}

/** Themes that can be rented as a prize now: rental-unlock themes within rank that are not owned for good. */
export function rentableThemes(m: MetaState): string[] {
  const rank = rankForXp(m.xp);
  return CATALOG.filter((i) => i.slot === 'theme' && i.unlock?.kind === 'rental' && i.rank <= rank && !m.owned.includes(i.id)).map((i) => i.id);
}

/** Add a prize to the save. Chips do not count as "earned" (that stays a measure of play). */
export function applyPrize(m: MetaState, prize: Prize, now: number): MetaState {
  if (prize.kind === 'chips') return { ...m, chips: Math.min(MAX_CHIPS, m.chips + prize.amount) };
  if (prize.kind === 'booster') return addBooster(m, prize.id);
  return { ...m, rentals: { ...m.rentals, [prize.itemId]: Math.max(m.rentals[prize.itemId] ?? 0, now + PRIZE_RENTAL_MS) } };
}

export const addBooster = (m: MetaState, id: BoosterId): MetaState => ({ ...m, boosters: { ...m.boosters, [id]: Math.min(MAX_STASH, m.boosters[id] + 1) } });

/** Take one booster out of the stash; null when there is none. */
export const takeBooster = (m: MetaState, id: BoosterId): MetaState | null => (m.boosters[id] < 1 ? null : { ...m, boosters: { ...m.boosters, [id]: m.boosters[id] - 1 } });

/** Streak Keeper: put a just-broken streak back (never lowers a streak that has already restarted higher). */
export const restoreStreak = (m: MetaState, n: number): MetaState => (m.streak >= n ? m : { ...m, streak: n, bestStreak: Math.max(m.bestStreak, n) });

export const stashTotal = (m: MetaState): number => Object.values(m.boosters).reduce((a, b) => a + b, 0);

/** Minutes (rounded up, at least 1) until `t`. */
export const minutesUntil = (t: number, now: number): number => Math.max(1, Math.ceil((t - now) / 60_000));
