/**
 * Web ads: Google's Ad Placement API (H5 Games Ads: `adBreak`/`adConfig`) for rewarded ads and
 * AdSense display units for the side banner. Nothing is loaded unless a publisher id is configured
 * AND the user consented; the one script is injected lazily by `warm()`. See ADS.md for CSP.
 */
import type { AdProvider, BannerSlot, WarmableProvider } from './ads';
import { adsConfig } from './config';

interface BreakResult {
  breakStatus?: string;
}
interface AdBreakOptions {
  type: 'reward';
  name: string;
  beforeReward: (show: () => void) => void;
  adViewed: () => void;
  adDismissed: () => void;
  adBreakDone: (r: BreakResult) => void;
}
type W = { adsbygoogle?: unknown[]; adBreak?: (o: AdBreakOptions) => void; adConfig?: (o: object) => void };

export function createWebProvider(consented: () => boolean): AdProvider | null {
  const { publisherId, sideSlotId, testMode, placementNames } = adsConfig.web;
  if (!/^ca-pub-\d+$/.test(publisherId)) return null;
  const w = globalThis as unknown as W;
  let loaded = false;

  const load = () => {
    if (loaded || !consented()) return;
    loaded = true;
    w.adsbygoogle = w.adsbygoogle || [];
    w.adBreak = w.adConfig = (o) => void w.adsbygoogle?.push(o);
    const s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${publisherId}`;
    s.dataset.adClient = publisherId;
    if (testMode) s.dataset.adbreakTest = 'on';
    document.head.appendChild(s);
    w.adConfig({ preloadAdBreaks: 'on', sound: 'off' });
  };

  const provider: WarmableProvider = {
    name: 'web',
    warm: load,
    rewardedReady: () => loaded && consented(),
    showRewarded: (placement) =>
      new Promise((resolve) => {
        if (!loaded || !w.adBreak) return resolve('unavailable');
        let viewed = false;
        w.adBreak({
          type: 'reward',
          name: placementNames[placement] || placement,
          beforeReward: (show) => show(),
          adViewed: () => (viewed = true),
          adDismissed: () => {},
          adBreakDone: (r) => resolve(viewed ? 'rewarded' : r.breakStatus === 'dismissed' ? 'dismissed' : 'unavailable'),
        });
      }),
    supportsBanner: (slot: BannerSlot) => slot === 'side' && !!sideSlotId && loaded && consented(),
    showBanner(slot, host) {
      if (slot !== 'side' || !host || !sideSlotId) return;
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.dataset.adClient = publisherId;
      ins.dataset.adSlot = sideSlotId;
      ins.dataset.adFormat = 'vertical';
      host.replaceChildren(ins);
      w.adsbygoogle?.push({});
    },
    hideBanner: () => {},
  };
  return provider;
}
