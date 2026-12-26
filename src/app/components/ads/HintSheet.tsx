import { useId, useRef, useState, useSyncExternalStore } from 'react';
import { audio } from '../../../game/audio/AudioManager';
import { watchForHint } from '../../../game/ads/flows';
import { getProvider, subscribeAds } from '../../../game/ads/ads';
import { HINT_CHIP_COST } from '../../../game/meta/hints';
import { payChipsHint } from '../../../game/meta/meta';
import { useDialog } from '../../../hooks/useDialog';
import { useProgress } from '../../../hooks/useStores';
import '../../../styles/ads.css';
import { IconButton } from '../Common';
import { useSuppressAds } from './suppress';

/**
 * Shown when today's free hints are used up. Every route is opt-in and labelled; Cancel is always there.
 * `onUnlocked` runs after a hint was earned (ad) or paid for (chips).
 */
export function HintSheet({ onClose, onUnlocked }: { onClose: () => void; onUnlocked: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const { meta } = useProgress();
  const provider = useSyncExternalStore(subscribeAds, getProvider);
  const adReady = provider.rewardedReady();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  useDialog(ref, { onEscape: busy ? undefined : onClose, initialFocus: '[data-autofocus]' });
  useSuppressAds(true);

  const watch = async () => {
    audio.play('button');
    setBusy(true);
    setStatus('');
    const outcome = await watchForHint();
    setBusy(false);
    if (outcome === 'rewarded') onUnlocked();
    else setStatus(outcome === 'dismissed' ? 'The ad was closed early, so no hint was added.' : 'No ad is available right now.');
  };
  const pay = () => {
    audio.play('coin');
    if (payChipsHint()) onUnlocked();
  };

  return (
    <div className="scrim" onClick={busy ? undefined : onClose}>
      <div ref={ref} className="sheet dialog ad-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <h2 id={titleId}>Need a hint?</h2>
          <IconButton icon="close" label="Cancel" onClick={onClose} />
        </div>
        <p className="ad-sheet__text">You’ve used today’s free hints. They come back at midnight. One hint covers every step for this level: tip, pencil lines and solution.</p>
        <div className="sheet__actions" style={{ marginTop: 0 }}>
          {adReady ? (
            <button type="button" className="btn btn-primary btn-block" data-autofocus aria-disabled={busy || undefined} onClick={() => !busy && void watch()}>
              Watch a short ad for a hint
            </button>
          ) : (
            <p className="ad-sheet__text">Ads aren’t available right now.</p>
          )}
          {meta.chips >= HINT_CHIP_COST ? (
            <button type="button" className={`btn btn-block ${adReady ? 'btn-secondary' : 'btn-primary'}`} data-autofocus={adReady ? undefined : ''} aria-disabled={busy || undefined} onClick={() => !busy && pay()}>
              Use {HINT_CHIP_COST} wood chips
            </button>
          ) : (
            <p className="ad-sheet__text">A hint costs {HINT_CHIP_COST} wood chips (you have {meta.chips}).</p>
          )}
          <button type="button" className="btn btn-secondary btn-block" data-autofocus={!adReady && meta.chips < HINT_CHIP_COST ? '' : undefined} onClick={onClose} aria-disabled={busy || undefined}>
            Cancel
          </button>
        </div>
        <p className="ad-sheet__status" role="status">
          {status}
        </p>
      </div>
    </div>
  );
}
