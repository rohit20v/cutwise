import { useEffect, useId, useRef, useState } from 'react';
import { audio } from '../../../game/audio/AudioManager';
import { BOOSTER_INFO, boostBlockedReason, boostWeights, pickBooster, type BoostContext } from '../../../game/boosters/boosters';
import { BOOSTER_IDS, PRICES, type BoosterId } from '../../../game/boosters/ids';
import { takeFromStash } from '../../../game/meta/meta';
import { useDialog } from '../../../hooks/useDialog';
import { useExit } from '../../../hooks/useExit';
import { useProgress } from '../../../hooks/useStores';
import { IconButton } from '../Common';
import { useSuppressAds } from '../ads/suppress';
import '../../../styles/boosters.css';
import { BoosterIcon } from './BoosterIcon';
import { Offer } from './Offer';

/**
 * In-level Boost. One booster per attempt: pick one from the stash, or watch an ad / pay chips for a random
 * one that suits the moment. It applies the instant it is revealed, so closing the sheet goes straight back to cutting.
 */
export function BoostSheet({
  context,
  draw,
  onApply,
  onClose: onClosed,
}: {
  context: BoostContext;
  /** One uniform draw in [0,1) from the attempt's seeded generator. */
  draw: () => number;
  onApply: (id: BoosterId) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { ref: scrim, close: onClose } = useExit(onClosed);
  const titleId = useId();
  const { meta } = useProgress();
  const [got, setGot] = useState<BoosterId | null>(null);
  useDialog(ref, { onEscape: onClose, initialFocus: '[data-autofocus]' });
  useSuppressAds(true);
  // The choices are replaced by the result: move focus to its button.
  useEffect(() => {
    if (got) ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, [got]);

  const weights = boostWeights(context);
  const anyUseful = BOOSTER_IDS.some((id) => weights[id] > 0);
  const stash = BOOSTER_IDS.filter((id) => meta.boosters[id] > 0);

  const reveal = (id: BoosterId) => {
    setGot(id);
    onApply(id);
  };

  return (
    <div ref={scrim} className="scrim" onClick={onClose}>
      <div ref={ref} className="sheet dialog ad-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <h2 id={titleId}>{got ? 'Boost applied' : 'Boost'}</h2>
          <IconButton icon="close" label={got ? 'Close' : 'Cancel'} onClick={onClose} />
        </div>
        {got ? (
          <>
            <div className="boost-flip" aria-hidden="true">
              <div className="boost-flip__face boost-flip__face--back" />
              <div className="boost-flip__face boost-flip__face--front">
                <span className="boost-flip__icon">
                  <BoosterIcon id={got} size={40} />
                </span>
                <strong>{BOOSTER_INFO[got].name}</strong>
              </div>
            </div>
            <p className="ad-sheet__text boost-flip__text" role="status">
              <strong>{BOOSTER_INFO[got].name}.</strong> {BOOSTER_INFO[got].text}
            </p>
            <button type="button" className="btn btn-primary btn-block" data-autofocus onClick={onClose}>
              Back to cutting
            </button>
          </>
        ) : (
          <>
            <p className="ad-sheet__text">One boost per level. It takes effect the moment you get it.</p>
            {stash.length > 0 && (
              <ul className="stash-pick" aria-label="Your boosters">
                {stash.map((id, i) => {
                  const blocked = boostBlockedReason(id, context);
                  return (
                  <li key={id}>
                    <button
                      type="button"
                      className="stash-pick__btn"
                      data-autofocus={i === 0 && weights[id] > 0 ? '' : undefined}
                      aria-disabled={weights[id] === 0 || undefined}
                      onClick={() => {
                        if (weights[id] === 0 || !takeFromStash(id)) return;
                        audio.play('achievement');
                        reveal(id);
                      }}
                    >
                      <BoosterIcon id={id} />
                      <span className="stash-pick__text">
                        <strong>{BOOSTER_INFO[id].name}</strong>
                        <span>{weights[id] === 0 ? (blocked ?? 'Not useful right now') : BOOSTER_INFO[id].text}</span>
                      </span>
                      <span className="stash-pick__count tabular">×{meta.boosters[id]}</span>
                    </button>
                  </li>
                  );
                })}
              </ul>
            )}
            {anyUseful ? (
              <Offer
                placement="booster"
                price={PRICES.boost}
                adLabel="Watch an ad for a random booster"
                payLabel={`Get a random booster · ${PRICES.boost} wood chips`}
                focusOnMount={stash.length === 0}
                onGranted={() => {
                  const id = pickBooster(context, draw());
                  if (id) reveal(id);
                }}
              />
            ) : (
              <p className="ad-sheet__text">No booster would help right now.</p>
            )}
            <button type="button" className="btn btn-secondary btn-block" data-autofocus={!anyUseful && stash.length === 0 ? '' : undefined} onClick={onClose}>
              Cancel
            </button>
          </>
        )}
      </div>
    </div>
  );
}
