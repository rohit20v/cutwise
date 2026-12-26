/**
 * Ads abstraction. CONTRACT (ads pass implements): the game only talks to `ads`; providers
 * (AdMob on iOS/Android via Capacitor, web display ads, a dev test provider) plug in behind it.
 */
export type BannerSlot = 'bottom' | 'side';
export type RewardPlacement = 'hint' | 'unlock';
export type RewardOutcome = 'rewarded' | 'dismissed' | 'unavailable';

export interface AdProvider {
  readonly name: string;
  /** Rewarded ads can be shown right now. */
  rewardedReady(): boolean;
  showRewarded(placement: RewardPlacement): Promise<RewardOutcome>;
  /** Banner support for a slot on this platform. */
  supportsBanner(slot: BannerSlot): boolean;
  showBanner(slot: BannerSlot, host?: HTMLElement): void;
  hideBanner(slot: BannerSlot): void;
}

const none: AdProvider = {
  name: 'none',
  rewardedReady: () => false,
  showRewarded: async () => 'unavailable',
  supportsBanner: () => false,
  showBanner: () => {},
  hideBanner: () => {},
};

export const ads: { provider: AdProvider } = { provider: none };
