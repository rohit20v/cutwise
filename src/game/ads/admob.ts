/**
 * Google AdMob through the Capacitor community plugin (`@capacitor-community/admob`), detected at
 * runtime — no SDK is bundled or installed. Unusable (returns null) unless the plugin is present
 * AND real IDs are set in config.ts. Without consent for personalised ads, requests are non-personalised.
 */
import type { AdProvider, BannerSlot, RewardPlacement } from './ads';
import { adsConfig } from './config';

/** The slice of the plugin API this file uses. */
interface AdMobPlugin {
  initialize(o?: { initializeForTesting?: boolean }): Promise<void>;
  prepareRewardVideoAd(o: { adId: string; npa?: boolean }): Promise<unknown>;
  showRewardVideoAd(): Promise<unknown>;
  showBanner(o: { adId: string; adSize: string; position: string; margin: number; npa?: boolean }): Promise<void>;
  removeBanner(): Promise<void>;
  addListener(event: string, cb: (e?: unknown) => void): Promise<{ remove(): Promise<void> }> | { remove(): Promise<void> };
}

type Cap = { Capacitor?: { getPlatform?: () => string; Plugins?: { AdMob?: AdMobPlugin } } };

export function createAdMobProvider(personalised: () => boolean): AdProvider | null {
  const cap = (globalThis as Cap).Capacitor;
  const plugin = cap?.Plugins?.AdMob;
  const ids = cap?.getPlatform?.() === 'ios' ? adsConfig.admob.ios : adsConfig.admob.android;
  if (!plugin || !ids.appId || !ids.rewardedId) return null;
  let ready: Promise<void> | null = null;
  const init = () => (ready ??= plugin.initialize().catch(() => void (ready = null)));
  let busy = false;

  return {
    name: 'admob',
    rewardedReady: () => !busy,
    async showRewarded(placement: RewardPlacement) {
      if (busy) return 'unavailable';
      busy = true;
      const handles: { remove(): Promise<void> }[] = [];
      try {
        await init();
        const outcome = new Promise<'rewarded' | 'dismissed'>((resolve) => {
          let rewarded = false;
          const on = async (event: string, cb: () => void) => handles.push(await plugin.addListener(event, cb));
          void on('onRewardedVideoAdReward', () => (rewarded = true));
          void on('onRewardedVideoAdDismissed', () => resolve(rewarded ? 'rewarded' : 'dismissed'));
        });
        await plugin.prepareRewardVideoAd({ adId: ids.rewardedUnits[placement] || ids.rewardedId, npa: !personalised() });
        await plugin.showRewardVideoAd();
        return await outcome;
      } catch {
        return 'unavailable';
      } finally {
        busy = false;
        for (const h of handles) void h.remove();
      }
    },
    supportsBanner: (slot: BannerSlot) => slot === 'bottom' && !!ids.bannerId,
    showBanner(slot) {
      if (slot !== 'bottom') return;
      void init().then(() => plugin.showBanner({ adId: ids.bannerId, adSize: 'BANNER', position: 'BOTTOM_CENTER', margin: 0, npa: !personalised() })).catch(() => {});
    },
    hideBanner(slot) {
      if (slot === 'bottom') void plugin.removeBanner().catch(() => {});
    },
  };
}
