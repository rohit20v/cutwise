import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { audio } from '../../../game/audio/AudioManager';
import { watchForHint } from '../../../game/ads/flows';
import { getProvider, subscribeAds } from '../../../game/ads/ads';
import { HINT_CHIP_COST } from '../../../game/meta/hints';
import { payChipsHint } from '../../../game/meta/meta';
import { useDialog } from '../../../hooks/useDialog';
import { useExit } from '../../../hooks/useExit';
import { useProgress } from '../../../hooks/useStores';
import '../../../styles/ads.css';
import { IconButton } from '../Common';
import { rejectFeedback } from './reject';
import { useSuppressAds } from './suppress';

/**
 * Shown when today's free hints are used up. Every route is opt-in and labelled; Cancel is always there.
 * `onUnlocked` runs after a hint was earned (ad) or paid for (chips).
 */
export function HintSheet({ onClose: onClosed, onUnlocked }: { onClose: () => void; onUnlocked: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { ref: scrim, close: onClose } = useExit(onClosed);
  const titleId = useId();
  const chipsId = useId();
  const { meta } = useProgress();
  const provider = useSyncExternalStore(subscribeAds, getProvider);
  // No provider (the shipped default): chips are the only route, no ad UI.
  const adsOn = provider.name !== 'none';
  const adReady = adsOn && provider.rewardedReady();
  const canPay = meta.chips >= HINT_CHIP_COST;
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ text: '', k: 0 });
  const say = (text: string) => setStatus((s) => ({ text, k: s.k + 1 }));
  useEffect(() => {
    if (!status.text) return;
    const t = setTimeout(() => setStatus((s) => ({ ...s, text: '' })), 2500);
    return () => clearTimeout(t);
  }, [status]);
  useDialog(ref, { onEscape: busy ? undefined : onClose, initialFocus: '[data-autofocus]' });
  useSuppressAds(true);

  const watch = async () => {
    audio.play('button');
    setBusy(true);
    say('');
    const outcome = await watchForHint();
    setBusy(false);
    if (outcome === 'rewarded') onUnlocked();
    else say(outcome === 'dismissed' ? 'The ad was closed early, so no hint was added.' : 'No ad is available right now.');
  };
  const pay = () => {
    audio.play('coin');
    if (payChipsHint()) onUnlocked();
  };

  return (
    <div ref={scrim} className="scrim" onClick={busy ? undefined : onClose}>
      <div ref={ref} className="sheet dialog ad-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <h2 id={titleId}>Need a hint?</h2>
          <IconButton icon="close" label="Cancel" onClick={onClose} />
        </div>
        <p className="ad-sheet__text">You’ve used today’s free hints. They come back at midnight. One hint covers every step for this level: tip, pencil lines and solution.</p>
        <div className="sheet__actions" style={{ marginTop: 0 }}>
          {adsOn &&
            (adReady ? (
              <button type="button" className="btn btn-primary btn-block" data-autofocus aria-disabled={busy || undefined} onClick={() => !busy && void watch()}>
                Watch a short ad for a hint
              </button>
            ) : (
              <p className="ad-sheet__text">Ads aren’t available right now.</p>
            ))}
          <button
            type="button"
            className={`btn btn-block ${adReady || !canPay ? 'btn-secondary' : 'btn-primary'}`}
            data-autofocus={!adReady && canPay ? '' : undefined}
            aria-disabled={busy || !canPay || undefined}
            aria-describedby={canPay ? undefined : chipsId}
            onClick={(e) => {
              if (busy) return;
              if (canPay) pay();
              else {
                rejectFeedback(e.currentTarget);
                say(`Need ${HINT_CHIP_COST - meta.chips} more chips`);
              }
            }}
          >
            Use {HINT_CHIP_COST} wood chips
          </button>
          {!canPay && (
            <p id={chipsId} className="sr-only">
              A hint costs {HINT_CHIP_COST} wood chips (you have {meta.chips}).
            </p>
          )}
          <button type="button" className="btn btn-secondary btn-block" data-autofocus={!adReady && !canPay ? '' : undefined} onClick={onClose} aria-disabled={busy || undefined}>
            Cancel
          </button>
        </div>
        <p key={status.k} className="ad-sheet__status" role="status">
          {status.text}
        </p>
      </div>
    </div>
  );
}
