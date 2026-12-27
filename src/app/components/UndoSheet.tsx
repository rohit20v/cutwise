import { useEffect, useId, useRef, useState } from 'react';
import { UNDO_CHIP_COST, UNDOS_PER_ATTEMPT } from '../../game/meta/undos';
import { useDialog } from '../../hooks/useDialog';
import { useExit } from '../../hooks/useExit';
import '../../styles/ads.css';
import { IconButton } from './Common';
import { useSuppressAds } from './ads/suppress';
import { Offer } from './boosters/Offer';

/**
 * Shown when a level's undos are used up. Opt-in routes only: a rewarded ad (when one is ready), wood
 * chips (always offered), or a free Restart. `onGranted` runs once an extra undo was earned or paid for,
 * and never after the sheet has gone (e.g. an ad that finishes after the player restarted).
 */
export function UndoSheet({ onClose: onClosed, onGranted, onRestart }: { onClose: () => void; onGranted: () => void; onRestart: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { ref: scrim, close } = useExit(onClosed);
  const titleId = useId();
  const textId = useId();
  // An ad is playing: Restart, Cancel, Escape and the scrim wait for it.
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const onClose = () => !busy && close();
  // Focus starts on a safe action (Cancel), never on paying; the dialog's description explains the options.
  useDialog(ref, { onEscape: onClose, initialFocus: '[data-initial]' });
  useSuppressAds(true);

  return (
    <div ref={scrim} className="scrim" onClick={onClose}>
      <div ref={ref} className="sheet dialog ad-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={textId} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <h2 id={titleId}>Out of undos</h2>
          <IconButton icon="close" label="Cancel" onClick={onClose} />
        </div>
        <p id={textId} className="ad-sheet__text">
          Each attempt allows {UNDOS_PER_ATTEMPT} undos. Restart is free and gives you {UNDOS_PER_ATTEMPT} fresh ones.
        </p>
        <div className="sheet__actions" style={{ marginTop: 0 }}>
          <Offer
            placement="undo"
            price={UNDO_CHIP_COST}
            adLabel="Watch an ad for 1 more"
            payLabel={`Use ${UNDO_CHIP_COST} wood chips for 1 more`}
            onBusy={setBusy}
            onGranted={() => alive.current && onGranted()}
          />
          <button type="button" className="btn btn-secondary btn-block" onClick={() => !busy && onRestart()} aria-disabled={busy || undefined}>
            Restart
          </button>
          <button type="button" className="btn btn-secondary btn-block" data-initial onClick={onClose} aria-disabled={busy || undefined}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
