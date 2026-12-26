/** Pure shop rules: buying, ad/rental unlocks and equipping cosmetics. */
import { unlockAchievements } from './achievements';
import { itemById } from './catalog';
import type { Achievement } from './meta';
import { rankForXp } from './rank';
import { isDefault, MAX_RENTAL_MS, type MetaState } from './state';

export type BuyResult =
  | { ok: true; meta: MetaState; achievements: Achievement[] }
  | { ok: false; reason: 'unknown' | 'owned' | 'rank' | 'chips' };

/** Rented and not yet expired. */
export const isRented = (meta: MetaState, id: string, now = Date.now()): boolean => (meta.rentals[id] ?? 0) > now;

/** Owned forever, or currently rented. */
export const isOwned = (meta: MetaState, id: string, now = Date.now()): boolean => {
  const item = itemById(id);
  return !!item && (isDefault(item) || meta.owned.includes(id) || isRented(meta, id, now));
};

/** Buy an item with chips and equip it. */
export function buy(meta: MetaState, id: string, today: string): BuyResult {
  const item = itemById(id);
  if (!item || item.price === 0) return { ok: false, reason: 'unknown' };
  if (meta.owned.includes(id)) return { ok: false, reason: 'owned' };
  if (rankForXp(meta.xp) < item.rank) return { ok: false, reason: 'rank' };
  if (meta.chips < item.price) return { ok: false, reason: 'chips' };
  const bought: MetaState = {
    ...meta,
    chips: meta.chips - item.price,
    owned: [...meta.owned, id],
    equipped: { ...meta.equipped, [item.slot]: id },
  };
  const { meta: next, unlocked } = unlockAchievements(bought, null, today);
  return { ok: true, meta: next, achievements: unlocked };
}

/** Equip an owned (or rented) item (equipping a slot's default item restores the original look). */
export function equip(meta: MetaState, id: string, now = Date.now()): MetaState {
  const item = itemById(id);
  if (!item || !isOwned(meta, id, now) || meta.equipped[item.slot] === id) return meta;
  return { ...meta, equipped: { ...meta.equipped, [item.slot]: id } };
}

/**
 * Count one rewarded ad towards an `unlock: {kind:'ads'}` item; at `watches` it becomes owned forever.
 * Items with a chip price also need the rank. Returns null when the item has no such unlock or is owned.
 */
export function watchForItem(meta: MetaState, id: string): { meta: MetaState; watched: number; total: number; owned: boolean } | null {
  const item = itemById(id);
  const u = item?.unlock;
  if (!item || u?.kind !== 'ads' || meta.owned.includes(id) || rankForXp(meta.xp) < item.rank) return null;
  const watched = (meta.adWatches[id] ?? 0) + 1;
  const owned = watched >= u.watches;
  const adWatches = { ...meta.adWatches, [id]: owned ? u.watches : watched };
  return {
    meta: owned ? { ...meta, adWatches, owned: [...meta.owned, id] } : { ...meta, adWatches },
    watched: Math.min(watched, u.watches),
    total: u.watches,
    owned,
  };
}

/** Grant (or extend from now) a rental after one rewarded ad. Null for items without a rental unlock. */
export function rentItem(meta: MetaState, id: string, now: number): MetaState | null {
  const item = itemById(id);
  if (item?.unlock?.kind !== 'rental' || meta.owned.includes(id) || rankForXp(meta.xp) < item.rank) return null;
  const until = Math.min(now + item.unlock.hours * 3_600_000, now + MAX_RENTAL_MS);
  return { ...meta, rentals: { ...meta.rentals, [id]: until } };
}

export { expireRentals } from './account';
