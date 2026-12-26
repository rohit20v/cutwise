import { progress } from '../progression/ProgressManager';
import { isNativeApp, setProvider, type WarmableProvider } from './ads';
import { adsConfig } from './config';

const hasAdMobIds = () => [adsConfig.admob.ios, adsConfig.admob.android].some((c) => c.appId && c.rewardedId);

/**
 * Pick the provider once at startup. Default is `none` (no ads, no space reserved, nothing loaded).
 * - DEV with `?testads`: the in-app test provider.
 * - Native app with AdMob IDs and the plugin present: AdMob.
 * - Web with a configured publisher id: Google Ad Placement API, which loads only after consent.
 */
export async function initAds(): Promise<void> {
  const personalised = () => progress.meta.adsConsent;
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('testads')) {
    setProvider((await import('./test')).testProvider);
    return;
  }
  let provider: WarmableProvider | null = null;
  if (isNativeApp()) {
    if (hasAdMobIds()) provider = (await import('./admob')).createAdMobProvider(personalised);
  } else if (adsConfig.web.publisherId) {
    provider = (await import('./web')).createWebProvider(personalised);
  }
  if (!provider) return;
  setProvider(provider);
  const p = provider;
  p.warm?.();
  // Consent can be switched on later in Settings: start loading then, never before.
  if (p.warm) progress.subscribe(() => p.warm?.());
}
