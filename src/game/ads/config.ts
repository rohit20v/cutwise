import type { RewardPlacement } from './ads';

/** Optional separate rewarded ad unit per placement (reporting and eCPM tuning). Missing = the platform's default `rewardedId`. */
export type PlacementUnits = Partial<Record<RewardPlacement, string>>;

/**
 * Ad network configuration. EMPTY on purpose: with no IDs here the game ships with no ads and loads
 * no third-party code. Fill these in only after creating the accounts described in ADS.md.
 * IDs are public identifiers (they appear in every app/page), not secrets.
 */
export const adsConfig = {
  /** Google AdMob (iOS/Android through the Capacitor AdMob community plugin). */
  admob: {
    ios: { appId: '', rewardedId: '', bannerId: '', rewardedUnits: {} as PlacementUnits },
    android: { appId: '', rewardedId: '', bannerId: '', rewardedUnits: {} as PlacementUnits },
  },
  /** Google Ad Placement API (H5 Games Ads) and AdSense display units for the web build. */
  web: {
    /** AdSense / H5 Games Ads publisher id, e.g. `ca-pub-0000000000000000`. */
    publisherId: '',
    /** Display-unit slot id for the right-hand side banner (AdSense). Optional. */
    sideSlotId: '',
    /** Optional report name per placement for the Ad Placement API's `name` field. Missing = the placement id (`wheel`, `crate`…). */
    placementNames: {} as PlacementUnits,
    /** Serve Google's test ads from the real script (use while developing the integration). */
    testMode: true,
  },
};
