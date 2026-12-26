import { useEffect, useId, useRef, useState } from 'react';
import { ThemeSwatch } from '../themes/ThemeSwatch';
import { swatch } from '../../../game/meta/library';
import type { Item, Slot } from '../../../game/meta/catalog';
import { audio } from '../../../game/audio/AudioManager';
import { haptics } from '../../../game/platform/haptics';
import { useDialog } from '../../../hooks/useDialog';
import { Icon } from '../Icon';
import { reducedMotion } from '../ads/reject';
import '../../../styles/unlock.css';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

export function Preview({ item }: { item: Item }) {
  if (item.slot === 'wood') return <img className="ws-preview ws-preview--wood" src={swatch(item.species ?? 'oak')} alt="" width={56} height={56} />;
  if (item.slot === 'blade')
    return (
      <svg className="ws-preview" viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r="22" fill={hex(item.look.body)} stroke={hex(item.look.rim)} strokeWidth="3" strokeDasharray="3 2.4" />
        <circle cx="28" cy="28" r="5" fill={hex(item.look.hub)} />
      </svg>
    );
  if (item.slot === 'bench')
    return (
      <span
        className="ws-preview ws-preview--bench"
        style={{ background: `linear-gradient(${hex(item.look.grid)}33 1px, transparent 1px) 0 0 / 14px 14px, linear-gradient(90deg, ${hex(item.look.grid)}33 1px, transparent 1px) 0 0 / 14px 14px, ${hex(item.look.surface)}` }}
      />
    );
  if (item.slot === 'theme') return <ThemeSwatch theme={item.theme} />;
  return (
    <svg className="ws-preview" viewBox="0 0 56 56" aria-hidden="true">
      {item.look.map((c, i) => (
        <circle key={i} cx={[18, 36, 26, 40][i]} cy={[20, 24, 38, 40][i]} r={[7, 5, 6, 4][i]} fill={hex(c)} />
      ))}
    </svg>
  );
}

export interface Reveal {
  item: Item;
  /** Chips before and after a purchase; absent for ad unlocks. */
  chips?: [number, number];
  /** 'rented' = temporary (ad rental). */
  rented?: boolean;
  /** The purchase already switched the item on. */
  equipped: boolean;
  achievements: string[];
}

const NEW_LABEL: Record<Slot, string> = { wood: 'New wood', blade: 'New blade', bench: 'New bench mat', dust: 'New sawdust', theme: 'New theme' };

/** Wood shavings that fly out once: [dx, dy, rotation, delay-ish size]. Decorative only. */
const SHAVINGS = [
  [-132, -70, -200], [-104, 40, 160], [-60, -118, 120], [-34, 86, -140], [18, -126, -90],
  [52, 92, 220], [98, -84, 180], [128, 24, -170], [-146, -8, 90], [142, -40, -110],
] as const;

/** Chips counting down from `from` to `to` (rAF, only while mounted). */
function useCountdown(from: number, to: number): number {
  const [n, setN] = useState(reducedMotion() ? to : from);
  useEffect(() => {
    if (n === to) return;
    let raf = 0;
    const start = performance.now() + 450;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / 700));
      setN(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);
  return n;
}

/** Celebration after a purchase or ad unlock. One component for every route into owning an item. */
export function UnlockReveal({ reveal, onUse, onClose }: { reveal: Reveal; onUse: () => void; onClose: () => void }) {
  const { item, chips, rented, equipped, achievements } = reveal;
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const count = useCountdown(chips?.[0] ?? 0, chips?.[1] ?? 0);
  useDialog(ref, { onEscape: onClose, initialFocus: '[data-autofocus]' });
  useEffect(() => {
    audio.play('coin');
    const t = setTimeout(() => audio.play('achievement'), 260);
    haptics.pattern('achievement');
    return () => clearTimeout(t);
  }, []);

  const hours = item.unlock?.kind === 'rental' ? item.unlock.hours : 0;
  const state = equipped ? 'Now in use' : 'Yours to keep';
  return (
    <div className="scrim scrim--center" onClick={onClose}>
      <div ref={ref} className="unlock dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="unlock__stage" aria-hidden="true">
          <span className="unlock__rays" />
          {SHAVINGS.map(([x, y, r], i) => (
            <i key={i} className="unlock__chip" style={{ '--x': `${x}px`, '--y': `${y}px`, '--r': `${r}deg`, '--c': ['--accent', '--oak', '--walnut'][i % 3] } as React.CSSProperties} />
          ))}
          <div className="unlock__art">
            <Preview item={item} />
          </div>
        </div>
        <p className="unlock__kind">{NEW_LABEL[item.slot]}</p>
        <h2 id={titleId} className="unlock__name">
          {item.name}
        </h2>
        <p className="unlock__state">
          {rented ? `${state} for ${hours} h` : state}
        </p>
        {chips && (
          <p className="unlock__chips">
            <span aria-hidden="true">
              <Icon name="chips" size={16} /> {count}
            </span>
            <span className="sr-only">{chips[1]} chips left</span>
            <span className="unlock__spent">−{item.price}</span>
          </p>
        )}
        {achievements.length > 0 && (
          <p className="unlock__ach">
            <Icon name="check" size={14} /> Achievement: {achievements.join(', ')}
          </p>
        )}
        <div className="unlock__actions">
          <button type="button" className="btn btn-primary" data-autofocus onClick={equipped ? onClose : onUse}>
            {equipped ? 'Nice!' : 'Use it now'}
          </button>
          {!equipped && (
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Later
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
