import { useId, useState } from 'react';
import { PRICES } from '../../../game/boosters/ids';
import { keepStreak } from '../../../game/meta/meta';
import { Icon } from '../Icon';
import '../../../styles/boosters.css';
import { Offer } from './Offer';

/** Completion sheet: a 3-star streak of `broken` (≥ 3) just ended. Offered once, never repeated for the same break. */
export function StreakKeeper({ broken }: { broken: number }) {
  const [step, setStep] = useState<'offer' | 'kept' | 'declined'>('offer');
  const titleId = useId();
  if (step === 'declined') return null;
  return (
    <section className="crate streak-keeper" aria-labelledby={titleId}>
      <h3 id={titleId} className="crate__title">
        <Icon name="flame" size={18} /> {step === 'kept' ? `Streak kept: ${broken} in a row` : `Your ${broken}-streak just ended`}
      </h3>
      {step === 'kept' ? (
        <p className="crate__text" role="status">
          Your streak is back at {broken}. A three-star clear on the next level makes it {broken + 1}.
        </p>
      ) : (
        <>
          <p className="crate__text">Three stars missed by a little. Keep it going?</p>
          <Offer
            placement="streak"
            price={PRICES.streak}
            adLabel={`Watch an ad to keep your ${broken} streak`}
            payLabel={`Keep your ${broken} streak · ${PRICES.streak} wood chips`}
            onGranted={() => {
              keepStreak(broken);
              setStep('kept');
            }}
          />
          <button type="button" className="btn btn-ghost btn-block" onClick={(e) => {
              // The card disappears: keep focus inside the sheet, on its main action.
              e.currentTarget.closest('[role="dialog"]')?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
              setStep('declined');
            }}>
            No thanks
          </button>
        </>
      )}
    </section>
  );
}
