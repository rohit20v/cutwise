import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { audio } from '../../../game/audio/AudioManager';
import { getProvider, subscribeAds } from '../../../game/ads/ads';
import { watchFor } from '../../../game/ads/flows';
import { payChips } from '../../../game/meta/meta';
import { useProgress } from '../../../hooks/useStores';
import '../../../styles/ads.css';
import { rejectFeedback } from '../ads/reject';

/**
 * The opt-in "watch an ad, or pay chips" pair every booster feature uses (same pattern as HintSheet).
 * With no ad provider (the shipped default) only the chips button shows. Nothing is granted until
 * `onGranted` runs: after a finished rewarded ad for THIS placement, or after the chips were spent.
 */
export function Offer({
  placement,
  price,
  adLabel,
  payLabel = `Use ${price} wood chips`,
  disabled,
  focusOnMount,
  onBusy,
  onGranted,
}: {
  placement: Parameters<typeof watchFor>[0];
  price: number;
  adLabel: string;
  payLabel?: string;
  /** Another action is running (e.g. the wheel is spinning). */
  disabled?: boolean;
  focusOnMount?: boolean;
  /** Told when an ad starts and finishes playing, so the host can hold its other actions meanwhile. */
  onBusy?: (busy: boolean) => void;
  onGranted: (via: 'ad' | 'chips') => void;
}) {
  const { meta } = useProgress();
  const provider = useSyncExternalStore(subscribeAds, getProvider);
  const adsOn = provider.name !== 'none';
  const adReady = adsOn && provider.rewardedReady();
  const canPay = meta.chips >= price;
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ text: '', k: 0 });
  const say = (text: string) => setStatus((s) => ({ text, k: s.k + 1 }));
  const chipsId = useId();
  const root = useRef<HTMLDivElement>(null);
  const inert = busy || disabled;

  useEffect(() => {
    if (focusOnMount) root.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, [focusOnMount]);
  useEffect(() => {
    if (!status.text) return;
    const t = setTimeout(() => setStatus((s) => ({ ...s, text: '' })), 3000);
    return () => clearTimeout(t);
  }, [status]);

  const watch = async () => {
    audio.play('button');
    setBusy(true);
    onBusy?.(true);
    say('');
    const outcome = await watchFor(placement);
    setBusy(false);
    onBusy?.(false);
    if (outcome === 'rewarded') onGranted('ad');
    else say(outcome === 'dismissed' ? 'The ad was closed early, so nothing was added.' : 'No ad is available right now.');
  };

  return (
    <div ref={root} className="offer">
      {adsOn &&
        (adReady ? (
          <button type="button" className="btn btn-primary btn-block" data-autofocus aria-disabled={inert || undefined} onClick={() => !inert && void watch()}>
            {adLabel}
          </button>
        ) : (
          <p className="ad-sheet__text">Ads aren’t available right now.</p>
        ))}
      <button
        type="button"
        className={`btn btn-block ${adReady || !canPay ? 'btn-secondary' : 'btn-primary'}`}
        data-autofocus={!adReady && canPay ? '' : undefined}
        aria-disabled={inert || !canPay || undefined}
        aria-describedby={canPay ? undefined : chipsId}
        onClick={(e) => {
          if (inert) return;
          if (canPay) {
            audio.play('coin');
            if (payChips(price)) onGranted('chips');
          } else {
            rejectFeedback(e.currentTarget);
            say(`Need ${price - meta.chips} more chips`);
          }
        }}
      >
        {payLabel}
      </button>
      {!canPay && (
        <p id={chipsId} className="sr-only">
          This costs {price} wood chips (you have {meta.chips}).
        </p>
      )}
      {/* One persistent region (never keyed): a status that mounts with its text is not announced. */}
      <p className="ad-sheet__status" role="status">
        {status.text && status.text + (status.k % 2 ? '' : '\u00a0')}
      </p>
    </div>
  );
}
