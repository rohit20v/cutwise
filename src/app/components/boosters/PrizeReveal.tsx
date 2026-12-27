import { useEffect, useId, useRef, type CSSProperties } from 'react';
import { audio } from '../../../game/audio/AudioManager';
import { BOOSTER_INFO } from '../../../game/boosters/boosters';
import { PRIZE_RENTAL_MS } from '../../../game/boosters/ids';
import type { Prize } from '../../../game/boosters/loot';
import { itemById } from '../../../game/meta/catalog';
import { haptics } from '../../../game/platform/haptics';
import { useDialog } from '../../../hooks/useDialog';
import { useExit } from '../../../hooks/useExit';
import { Icon } from '../Icon';
import { Say } from '../LiveRegion';
import { Preview } from '../workshop/UnlockReveal';
import '../../../styles/unlock.css';
import '../../../styles/boosters.css';
import { BoosterIcon } from './BoosterIcon';

/** Wood shavings that fly out once: [dx, dy, rotation]. Decorative only. */
const SHAVINGS = [
  [-120, -64, -200], [-84, 56, 160], [-40, -112, 120], [30, 84, -140], [70, -104, -90], [118, 30, 220], [-142, -6, 90], [140, -46, -110],
] as const;

export interface PrizeText {
  kicker: string;
  name: string;
  detail: string;
}

export function prizeText(prize: Prize): PrizeText {
  if (prize.kind === 'chips') return { kicker: 'Wood chips', name: `+${prize.amount} chips`, detail: 'Added to your balance' };
  if (prize.kind === 'booster') return { kicker: 'Booster', name: BOOSTER_INFO[prize.id].name, detail: `${BOOSTER_INFO[prize.id].text} Added to your stash.` };
  const item = itemById(prize.itemId);
  return { kicker: 'Theme rental', name: item?.name ?? 'Theme', detail: `Yours for ${PRIZE_RENTAL_MS / 3_600_000} h` };
}

/** The celebration itself (rays, shavings, pop), shared by the crate (inline in the sheet) and the wheel (dialog). */
export function PrizeCard({ prize, kicker }: { prize: Prize; kicker: string }) {
  const t = prizeText(prize);
  const item = prize.kind === 'rental' ? itemById(prize.itemId) : undefined;
  useEffect(() => {
    audio.play('coin');
    const timer = setTimeout(() => audio.play('achievement'), 260);
    haptics.pattern('achievement');
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="prize">
      <Say text={`${kicker}. ${t.kicker}: ${t.name}. ${t.detail}`} />
      <div className="unlock__stage prize__stage" aria-hidden="true">
        <span className="unlock__rays" />
        {SHAVINGS.map(([x, y, r], i) => (
          <i key={i} className="unlock__chip" style={{ '--x': `${x}px`, '--y': `${y}px`, '--r': `${r}deg`, '--c': ['--accent', '--oak', '--walnut'][i % 3] } as CSSProperties} />
        ))}
        <div className="unlock__art prize__art">
          {item ? <Preview item={item} /> : prize.kind === 'booster' ? <BoosterIcon id={prize.id} size={56} /> : <Icon name="chips" size={56} />}
        </div>
      </div>
      <p className="unlock__kind">
        {kicker} · {t.kicker}
      </p>
      <p className="unlock__name prize__name">{t.name}</p>
      <p className="unlock__state">{t.detail}</p>
    </div>
  );
}

/** Wheel result: the card in a dialog. Rentals offer to switch to the theme straight away. */
export function PrizeDialog({ prize, kicker, onUse, onClose: onClosed }: { prize: Prize; kicker: string; onUse?: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { ref: scrim, close: onClose } = useExit(onClosed);
  const titleId = useId();
  useDialog(ref, { onEscape: onClose, initialFocus: '[data-autofocus]' });
  const rental = prize.kind === 'rental' && onUse;
  return (
    <div ref={scrim} className="scrim scrim--center" onClick={onClose}>
      <div ref={ref} className="unlock dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <h2 id={titleId} className="sr-only">
          {kicker}
        </h2>
        <PrizeCard prize={prize} kicker={kicker} />
        <div className="unlock__actions">
          <button
            type="button"
            className="btn btn-primary"
            data-autofocus
            onClick={() => {
              if (rental) onUse();
              onClose();
            }}
          >
            {rental ? 'Use it now' : 'Nice!'}
          </button>
          {rental && (
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Later
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
