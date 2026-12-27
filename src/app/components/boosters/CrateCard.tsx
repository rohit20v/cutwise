import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { attemptRng, CRATE_SALT, type Attempt } from '../../../game/boosters/attempt';
import { PRICES } from '../../../game/boosters/ids';
import { crateOdds, rollCrate, type Prize } from '../../../game/boosters/loot';
import { equipItem, grantPrize, rentablePrizeThemes } from '../../../game/meta/meta';
import { audio } from '../../../game/audio/AudioManager';
import { Icon } from '../Icon';
import '../../../styles/boosters.css';
import { OddsList } from './OddsList';
import { Offer } from './Offer';
import { PrizeCard } from './PrizeReveal';

/**
 * Lucky crate on the completion sheet. Collapsed it is one row; opening it shows the odds first, then the two
 * ways to open it. The crate is rolled from the attempt's seed, so it is the same crate however often the sheet is reopened.
 */
export function CrateCard({ attempt }: { attempt: Attempt }) {
  const [step, setStep] = useState<'closed' | 'odds' | 'won'>(attempt.crateOpened ? 'won' : 'closed');
  const [prize, setPrize] = useState<Prize | null>(null);
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const declined = useRef(false);
  // "Not now" removes the focused button: park focus on the card heading instead of dropping it to <body>.
  useEffect(() => {
    if (step === 'closed' && declined.current) {
      declined.current = false;
      heading.current?.focus();
    }
  }, [step]);
  const rentable = useMemo(() => (step === 'won' ? [] : rentablePrizeThemes()), [step]);
  const odds = useMemo(() => crateOdds(rentable.length > 0), [rentable]);

  const open = () => {
    attempt.crateOpened = true;
    const won = rollCrate(attemptRng(attempt, CRATE_SALT), rentable);
    grantPrize(won);
    setPrize(won);
    setStep('won');
  };

  return (
    <section className="crate" aria-labelledby={titleId}>
      <div className="crate__head">
        <h3 id={titleId} ref={heading} tabIndex={-1} className="crate__title">
          <Icon name="bag" size={18} /> Lucky crate
        </h3>
        {step === 'closed' && (
          <button
            type="button"
            className="btn btn-secondary crate__open"
            onClick={() => {
              audio.play('button');
              setStep('odds');
            }}
          >
            Open crate
          </button>
        )}
      </div>
      {step === 'closed' && <p className="crate__text">A bonus for finishing. See the odds before you open it.</p>}
      {step === 'odds' && (
        <>
          <OddsList rows={odds} title="Odds" />
          <Offer placement="crate" price={PRICES.crate} adLabel="Watch an ad to open" payLabel={`Open for ${PRICES.crate} wood chips`} focusOnMount onGranted={open} />
          <button type="button" className="btn btn-ghost btn-block" onClick={() => {
              declined.current = true;
              setStep('closed');
            }}>
            Not now
          </button>
        </>
      )}
      {step === 'won' &&
        (prize ? (
          <>
            <PrizeCard prize={prize} kicker="Lucky crate" />
            {prize.kind === 'rental' && (
              <button type="button" className="btn btn-secondary btn-block" onClick={() => equipItem(prize.itemId)}>
                Use it now
              </button>
            )}
          </>
        ) : (
          <p className="crate__text">Crate opened.</p>
        ))}
    </section>
  );
}
