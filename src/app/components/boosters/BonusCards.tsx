import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { BOOSTER_INFO } from '../../../game/boosters/boosters';
import { BONUS_CHARGES, BOOSTER_IDS, PRICES } from '../../../game/boosters/ids';
import { wheelOdds, wheelSlices, WHEEL_SLICES, type PrizeClass } from '../../../game/boosters/loot';
import { minutesUntil } from '../../../game/meta/bonus';
import { chargeHappyOnce, chargeWheelOnce, equipItem, rentablePrizeThemes, type WheelCharge } from '../../../game/meta/meta';
import { useProgress } from '../../../hooks/useStores';
import { prefersReducedMotion } from '../../../hooks/motion';
import { audio } from '../../../game/audio/AudioManager';
import { Icon } from '../Icon';
import '../../../styles/boosters.css';
import { BoosterIcon } from './BoosterIcon';
import { OddsList } from './OddsList';
import { Offer } from './Offer';
import { PrizeDialog } from './PrizeReveal';
import { useNow } from './useHappy';

const SPIN_MS = 4200;
const SLICE_DEG = 360 / WHEEL_SLICES;
const SLICE_COLOR: Record<PrizeClass, string> = { chips: 'var(--bg-3)', big: 'var(--accent)', booster: 'var(--oak)', rental: 'var(--success)' };

const wheelBackground = (slices: readonly PrizeClass[]) =>
  `repeating-conic-gradient(var(--bg-2) 0 1deg, transparent 1deg ${SLICE_DEG}deg), conic-gradient(${slices.map((c, i) => `${SLICE_COLOR[c]} ${i * SLICE_DEG}deg ${(i + 1) * SLICE_DEG}deg`).join(',')})`;

/** "Charge 2 of 3" pips; the text is the accessible version. */
function Pips({ n }: { n: number }) {
  return (
    <p className="bonus__pips tabular">
      <span aria-hidden="true">
        {Array.from({ length: BONUS_CHARGES }, (_, i) => (
          <i key={i} className={i < n ? 'on' : ''} />
        ))}
      </span>
      {n} of {BONUS_CHARGES} charged
    </p>
  );
}

/** When the charge button is replaced (the wheel locks, Happy Hour starts) its focus would be lost: move it to the card heading. */
function useKeepFocus(replaced: boolean, heading: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (replaced && document.activeElement === document.body) heading.current?.focus();
  }, [replaced, heading]);
}

/** Three charges (rewarded ad or chips each), then the wheel spins; locked for an hour afterwards. */
export function WheelCard() {
  const { meta } = useProgress();
  const now = useNow([meta.wheel.readyAt]);
  const locked = meta.wheel.readyAt > now;
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useKeepFocus(locked, heading);
  const [rot, setRot] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [won, setWon] = useState<Extract<WheelCharge, { spin: true }> | null>(null);
  const [said, setSaid] = useState('');
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const odds = wheelOdds(rentablePrizeThemes().length > 0);
  const oddsKey = odds.map((o) => o.cls).join();
  const slices = useMemo(() => wheelSlices(odds), [oddsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = meta.wheel.charges + 1;
  const last = next === BONUS_CHARGES;

  const charge = () => {
    const r = chargeWheelOnce();
    if (!r) return;
    if (!r.spin) return setSaid(`Wheel charged ${r.charges} of ${BONUS_CHARGES}.`);
    setSaid('Spinning the wheel.');
    const landing = slices.map((c, i) => (c === r.cls ? i : -1)).filter((i) => i >= 0);
    const centre = (landing[Math.floor(Math.random() * landing.length)] + 0.5) * SLICE_DEG;
    const reduced = prefersReducedMotion();
    setRot((cur) => cur + 5 * 360 + ((((-centre - cur) % 360) + 360) % 360));
    setSpinning(!reduced);
    timer.current = window.setTimeout(
      () => {
        setSpinning(false);
        setWon(r);
        setSaid('');
      },
      reduced ? 0 : SPIN_MS,
    );
  };

  return (
    <section className="bonus__card" aria-labelledby={titleId} data-testid="wheel">
      <h2 id={titleId} ref={heading} tabIndex={-1} className="bonus__title">
        Bonus wheel
      </h2>
      <div className="wheel" aria-hidden="true">
        <span className="wheel__pointer" />
        <div className={`wheel__disc ${spinning ? 'wheel__disc--spin' : ''}`} style={{ background: wheelBackground(slices), transform: `rotate(${rot}deg)` }} data-testid="wheel-disc" />
      </div>
      <OddsList rows={odds} title="Wheel odds" />
      {locked ? (
        <p className="bonus__state" data-testid="wheel-cooldown">
          Ready in {minutesUntil(meta.wheel.readyAt, now)} min
        </p>
      ) : (
        <>
          <Pips n={meta.wheel.charges} />
          <Offer
            placement="wheel"
            price={PRICES.wheelCharge}
            adLabel={last ? 'Watch an ad and spin' : `Watch an ad to charge (${next} of ${BONUS_CHARGES})`}
            payLabel={`${last ? 'Spin' : `Charge (${next} of ${BONUS_CHARGES})`} · ${PRICES.wheelCharge} wood chips`}
            disabled={spinning}
            onGranted={charge}
          />
        </>
      )}
      <p className="sr-only" role="status">
        {said}
      </p>
      {won && <PrizeDialog prize={won.prize} kicker="Bonus wheel" onUse={won.prize.kind === 'rental' ? () => equipItem((won.prize as { itemId: string }).itemId) : undefined} onClose={() => setWon(null)} />}
    </section>
  );
}

/** Same three-charge model; the last charge starts 30 minutes of double chips, then a cooldown to one hour after activation. */
export function HappyCard() {
  const { meta } = useProgress();
  const h = meta.happy;
  const now = useNow([h.until, h.readyAt]);
  const active = h.until > now;
  const cooling = h.readyAt > now;
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useKeepFocus(cooling, heading);
  const [said, setSaid] = useState('');
  const next = h.charges + 1;
  const last = next === BONUS_CHARGES;

  return (
    <section className="bonus__card" aria-labelledby={titleId} data-testid="happy">
      <h2 id={titleId} ref={heading} tabIndex={-1} className="bonus__title">
        Happy Hour
      </h2>
      <p className="bonus__text">Double wood chips on campaign, commission and timed levels for 30 minutes. Not Zen or the weekly boss.</p>
      {active && (
        <p className="bonus__state bonus__state--on" data-testid="happy-active">
          <Icon name="chips" size={16} /> Active · {minutesUntil(h.until, now)} min left
        </p>
      )}
      {cooling ? (
        <p className="bonus__state" data-testid="happy-cooldown">
          Ready again in {minutesUntil(h.readyAt, now)} min
        </p>
      ) : (
        <>
          <Pips n={h.charges} />
          <Offer
            placement="happy-hour"
            price={PRICES.happyCharge}
            adLabel={last ? 'Watch an ad to start Happy Hour' : `Watch an ad to charge (${next} of ${BONUS_CHARGES})`}
            payLabel={`${last ? 'Start Happy Hour' : `Charge (${next} of ${BONUS_CHARGES})`} · ${PRICES.happyCharge} wood chips`}
            onGranted={() => {
              const r = chargeHappyOnce();
              if (!r) return;
              if (r.activated) audio.play('achievement');
              setSaid(r.activated ? 'Happy Hour started. Double chips for 30 minutes.' : `Happy Hour charged ${r.charges} of ${BONUS_CHARGES}.`);
            }}
          />
        </>
      )}
      <p className="sr-only" role="status">
        {said}
      </p>
    </section>
  );
}

/** What is in the stash and what each booster does. */
export function StashCard() {
  const { meta } = useProgress();
  const titleId = useId();
  return (
    <section className="bonus__card" aria-labelledby={titleId} data-testid="stash">
      <h2 id={titleId} className="bonus__title">
        Your boosters
      </h2>
      <p className="bonus__text">Won from crates and the wheel. Use one with the Boost button during a level, no ad needed.</p>
      <ul className="stash">
        {BOOSTER_IDS.map((id) => (
          <li key={id} className={`stash__row ${meta.boosters[id] === 0 ? 'stash__row--empty' : ''}`}>
            <BoosterIcon id={id} />
            <span className="stash__text">
              <strong>{BOOSTER_INFO[id].name}</strong>
              <span>{BOOSTER_INFO[id].text}</span>
            </span>
            <span className="stash__count tabular" aria-label={`${meta.boosters[id]} owned`}>
              ×{meta.boosters[id]}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
