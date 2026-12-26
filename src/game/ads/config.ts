/**
 * Ad network configuration. EMPTY on purpose: with no IDs here the game ships with no ads and loads
 * no third-party code. Fill these in only after creating the accounts described in ADS.md.
 * IDs are public identifiers (they appear in every app/page), not secrets.
 */
export const adsConfig = {
  /** Google AdMob (iOS/Android through the Capacitor AdMob community plugin). */
  admob: {
    ios: { appId: '', rewardedId: '', bannerId: '' },
    android: { appId: '', rewardedId: '', bannerId: '' },
  },
  /** Google Ad Placement API (H5 Games Ads) and AdSense display units for the web build. */
  web: {
    /** AdSense / H5 Games Ads publisher id, e.g. `ca-pub-0000000000000000`. */
    publisherId: '',
    /** Display-unit slot id for the right-hand side banner (AdSense). Optional. */
    sideSlotId: '',
    /** Serve Google's test ads from the real script (use while developing the integration). */
    testMode: true,
  },
};
