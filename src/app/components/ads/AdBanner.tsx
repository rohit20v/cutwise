import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getProvider, isNativeApp, subscribeAds, type BannerSlot } from '../../../game/ads/ads';
import { useProgress } from '../../../hooks/useStores';
import '../../../styles/ads.css';
import { useAdsSuppressed } from './suppress';

const QUERY: Record<BannerSlot, string> = {
  bottom: '(max-width: 719.98px)',
  side: '(min-width: 1100px) and (min-height: 680px)',
};

const useMedia = (q: string): boolean =>
  useSyncExternalStore(
    (fn) => {
      const m = matchMedia(q);
      m.addEventListener('change', fn);
      return () => m.removeEventListener('change', fn);
    },
    () => matchMedia(q).matches,
  );

/**
 * A banner slot. Renders nothing (reserves no space) unless the active provider supports this slot
 * on this screen size. While a dialog is open the space stays but the ad is hidden and inert.
 * Never focusable by us; the label lets screen readers skip it as an advertisement landmark.
 */
export function AdBanner({ slot }: { slot: BannerSlot }) {
  const provider = useSyncExternalStore(subscribeAds, getProvider);
  useProgress(); // consent changes can enable a provider
  const fits = useMedia(QUERY[slot]) || (slot === 'bottom' && isNativeApp());
  const suspended = useAdsSuppressed();
  const reserve = fits && provider.supportsBanner(slot);
  const show = reserve && !suspended;
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!show || !el) return;
    provider.showBanner(slot, el);
    return () => provider.hideBanner(slot);
  }, [show, provider, slot]);

  if (!reserve) return null;
  return (
    <aside className={`ad-slot ad-slot--${slot}`} aria-label="Advertisement" data-testid={`ad-${slot}`} data-suspended={suspended || undefined} inert={suspended || undefined}>
      <div ref={host} className="ad-slot__host" />
    </aside>
  );
}
