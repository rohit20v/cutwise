/**
 * Ads abstraction. CONTRACT (ads pass implements): the game only talks to `ads`; providers
 * (AdMob on iOS/Android via Capacitor, web display ads, a dev test provider) plug in behind it.
 */
export type BannerSlot = 'bottom' | 'side';
/**
 * Where a rewarded ad was requested from. The app grants the reward for the placement that asked
 * (each `showRewarded` call resolves for its own request), and providers may map placements to
 * separate ad units for reporting.
 */
export type RewardPlacement = 'hint' | 'unlock' | 'booster' | 'second-chance' | 'crate' | 'streak' | 'wheel' | 'happy-hour' | 'undo';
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

// ---- Runtime plumbing (not part of the provider contract) ----

const listeners = new Set<() => void>();

/** Swap the active provider and tell subscribers (banner slots, hint/shop UI). */
export function setProvider(p: AdProvider): void {
  if (ads.provider === p) return;
  ads.provider = p;
  for (const l of listeners) l();
}

export const subscribeAds = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export const getProvider = (): AdProvider => ads.provider;

/** Providers that need to start loading (scripts, SDK) once consent / configuration allow it. */
export interface WarmableProvider extends AdProvider {
  warm?(): void;
}

/** Running inside the Capacitor iOS/Android shell. */
export const isNativeApp = (): boolean => !!(globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
