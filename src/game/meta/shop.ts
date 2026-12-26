/** Pure shop rules: buying and equipping cosmetics. */
import { unlockAchievements } from './achievements';
import { itemById } from './catalog';
import type { Achievement } from './meta';
import { rankForXp } from './rank';
import type { MetaState } from './state';

export type BuyResult =
  | { ok: true; meta: MetaState; achievements: Achievement[] }
  | { ok: false; reason: 'unknown' | 'owned' | 'rank' | 'chips' };

export const isOwned = (meta: MetaState, id: string): boolean => {
  const item = itemById(id);
  return !!item && (item.price === 0 || meta.owned.includes(id));
};

/** Buy an item and equip it. */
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

/** Equip an owned item (equipping a slot's default item restores the original look). */
export function equip(meta: MetaState, id: string): MetaState {
  const item = itemById(id);
  if (!item || !isOwned(meta, id) || meta.equipped[item.slot] === id) return meta;
  return { ...meta, equipped: { ...meta.equipped, [item.slot]: id } };
}
