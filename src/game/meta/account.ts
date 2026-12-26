/**
 * Light account-level meta operations used at app start and in Settings. Kept out of meta.ts
 * so the reward/achievement code stays out of the initial bundle.
 */
import { progress } from '../progression/ProgressManager';
import { DEFAULT_IDS } from './catalog';
import type { MetaState } from './state';

/** Drop expired rentals and put the slot default back on anything equipped from one. Same object when nothing changed. */
export function expireRentals(meta: MetaState, now: number): MetaState {
  const ids = Object.keys(meta.rentals);
  if (!ids.some((id) => meta.rentals[id] <= now)) return meta;
  const rentals: Record<string, number> = {};
  for (const id of ids) if (meta.rentals[id] > now) rentals[id] = meta.rentals[id];
  const equipped = { ...meta.equipped };
  for (const slot of Object.keys(equipped) as (keyof typeof equipped)[]) {
    const id = equipped[slot];
    if (id in meta.rentals && !(id in rentals) && !meta.owned.includes(id)) equipped[slot] = DEFAULT_IDS[slot];
  }
  return { ...meta, rentals, equipped };
}

/** Expire rentals now (app start, tab return, opening the shop). */
export function refreshRentals(): void {
  const next = expireRentals(progress.meta, Date.now());
  if (next !== progress.meta) progress.setMeta(next);
}

export function setAdsConsent(on: boolean): void {
  if (progress.meta.adsConsent !== on) progress.setMeta({ ...progress.meta, adsConsent: on });
}
