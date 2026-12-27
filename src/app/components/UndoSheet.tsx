import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { audio } from '../../game/audio/AudioManager';
import { watchFor } from '../../game/ads/flows';
import { getProvider, subscribeAds } from '../../game/ads/ads';
import { UNDO_CHIP_COST, payChipsUndo } from '../../game/meta/undos';
import { useDialog } from '../../hooks/useDialog';
import { useExit } from '../../hooks/useExit';
import { useProgress } from '../../hooks/useStores';
import '../../styles/ads.css';
import { IconButton } from './Common';
import { rejectFeedback } from './ads/reject';
import { useSuppressAds } from './ads/suppress';

/**
 * Shown when a level's undos are used up. Opt-in routes only: a rewarded ad (when a provider is active),
 * wood chips (the default), or a free Restart. `onGranted` runs once an extra undo was earned or paid for.
 */
export function UndoSheet({ onClose: onClosed, onGranted, onRestart }: { onClose: () => void; onGranted: () => void; onRestart: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { ref: scrim, close: onClose } = useExit(onClosed);
  const titleId = useId();
  const chipsId = useId();
  const { meta } = useProgress();
  const provider = useSyncExternalStore(subscribeAds, getProvider);
  const adsOn = provider.name !== 'none';
  const adReady = adsOn && provider.rewardedReady();
  const canPay = meta.chips >= UNDO_CHIP_COST;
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
    const outcome = await watchFor('undo');
    setBusy(false);
    if (outcome === 'rewarded') onGranted();
    else say(outcome === 'dismissed' ? 'The ad was closed early, so no undo was added.' : 'No ad is available right now.');
  };
  const pay = () => {
    audio.play('coin');
    if (payChipsUndo()) onGranted();
  };

  return (
    <div ref={scrim} className="scrim" onClick={busy ? undefined : onClose}>
      <div ref={ref} className="sheet dialog ad-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <h2 id={titleId}>Out of undos</h2>
          <IconButton icon="close" label="Cancel" onClick={onClose} />
        </div>
        <p className="ad-sheet__text">Each attempt allows 2 undos. Restart is free and gives you 2 fresh ones.</p>
        <div className="sheet__actions" style={{ marginTop: 0 }}>
          {adsOn &&
            (adReady ? (
              <button type="button" className="btn btn-primary btn-block" data-autofocus aria-disabled={busy || undefined} onClick={() => !busy && void watch()}>
                Watch an ad for 1 more
              </button>
            ) : (
              <p className="ad-sheet__text">Ads aren’t available right now.</p>
            ))}
          {!adsOn && (
            <button
              type="button"
              className={`btn btn-block ${canPay ? 'btn-primary' : 'btn-secondary'}`}
              data-autofocus={canPay ? '' : undefined}
              aria-disabled={busy || !canPay || undefined}
              aria-describedby={canPay ? undefined : chipsId}
              onClick={(e) => {
                if (busy) return;
                if (canPay) pay();
                else {
                  rejectFeedback(e.currentTarget);
                  say(`Need ${UNDO_CHIP_COST - meta.chips} more chips`);
                }
              }}
            >
              Use {UNDO_CHIP_COST} wood chips for 1 more
            </button>
          )}
          {!adsOn && !canPay && (
            <p id={chipsId} className="sr-only">
              An extra undo costs {UNDO_CHIP_COST} wood chips (you have {meta.chips}).
            </p>
          )}
          <button type="button" className="btn btn-secondary btn-block" data-autofocus={!adsOn && !canPay ? '' : undefined} onClick={onRestart} aria-disabled={busy || undefined}>
            Restart
          </button>
          <button type="button" className="btn btn-secondary btn-block" onClick={onClose} aria-disabled={busy || undefined}>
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
