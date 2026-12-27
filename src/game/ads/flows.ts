/** Rewarded-ad flows: show the ad, then (only if it was earned) apply the reward. */
import { grantAdHint, recordItemAd, rentFromAd } from '../meta/meta';
import { itemById } from '../meta/catalog';
import { ads, type RewardOutcome, type RewardPlacement } from './ads';

/** Watch a rewarded ad; on success one hint unlock is granted and spent. */
export async function watchForHint(): Promise<RewardOutcome> {
  const outcome = await ads.provider.showRewarded('hint');
  if (outcome === 'rewarded') grantAdHint();
  return outcome;
}

export type ItemAdResult = { outcome: RewardOutcome; watched?: number; total?: number; owned?: boolean; rented?: boolean };

/** Watch a rewarded ad for a shop item: counts towards an `ads` unlock or starts a rental. */
export async function watchForItem(id: string): Promise<ItemAdResult> {
  const kind = itemById(id)?.unlock?.kind;
  if (!kind) return { outcome: 'unavailable' };
  const outcome = await ads.provider.showRewarded('unlock');
  if (outcome !== 'rewarded') return { outcome };
  if (kind === 'rental') return { outcome, rented: rentFromAd(id) };
  return { outcome, ...recordItemAd(id) };
}

/**
 * Watch a rewarded ad for a booster-economy feature. The placement travels with the request, and the
 * caller applies the reward only when THIS promise resolves 'rewarded', so an ad can never pay another feature.
 */
export const watchFor = (placement: Exclude<RewardPlacement, 'hint' | 'unlock'>): Promise<RewardOutcome> => ads.provider.showRewarded(placement);
