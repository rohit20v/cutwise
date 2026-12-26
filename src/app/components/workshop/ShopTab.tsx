import { useId, useRef, useState } from 'react';
import { CATALOG, SLOTS, type Item } from '../../../game/meta/catalog';
import { ThemeSwatch } from '../themes/ThemeSwatch';
import { buyItem, equipItem } from '../../../game/meta/meta';
import { rankForXp } from '../../../game/meta/rank';
import { isOwned } from '../../../game/meta/shop';
import { swatch } from '../../../game/meta/library';
import type { MetaState } from '../../../game/meta/state';
import { useDialog } from '../../../hooks/useDialog';
import { audio } from '../../../game/audio/AudioManager';
import { Icon } from '../Icon';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

function Preview({ item }: { item: Item }) {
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

function Confirm({ item, onCancel, onConfirm }: { item: Item; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const textId = useId();
  useDialog(ref, { onEscape: onCancel, modal: false, initialFocus: '[data-autofocus]' });
  return (
    <div ref={ref} className="ws-confirm dialog" role="group" aria-label={`Buy ${item.name}`} aria-describedby={textId} tabIndex={-1}>
      <p id={textId}>
        Buy {item.name} for {item.price} chips?
      </p>
      <div className="ws-confirm__row">
        <button type="button" className="btn btn-secondary ws-btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary ws-btn" data-autofocus onClick={onConfirm}>
          Buy
        </button>
      </div>
    </div>
  );
}

export function ShopTab({ meta, announce }: { meta: MetaState; announce: (text: string) => void }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const rank = rankForXp(meta.xp);
  const refuse = (text: string) => {
    announce(text);
    audio.play('reject');
  };

  const confirmBuy = (item: Item) => {
    setConfirming(null);
    const r = buyItem(item.id);
    if (!r.ok) return announce('Purchase failed');
    audio.play('coin');
    announce([`Bought and equipped ${item.name}`, ...r.achievements.map((a) => `Achievement unlocked: ${a.title}`)].join('. '));
  };

  return (
    <>
      {SLOTS.map(({ slot, title }) => (
        <section key={slot} className="ws-section" aria-labelledby={`shop-${slot}`}>
          <h2 id={`shop-${slot}`} className="ws-section__title">
            {title}
          </h2>
          <ul className="ws-list">
            {CATALOG.filter((i) => i.slot === slot).map((item) => {
              const owned = isOwned(meta, item.id);
              const active = meta.equipped[slot] === item.id;
              const short = item.price - meta.chips;
              return (
                <li key={item.id} className="ws-card" data-active={active || undefined}>
                  <Preview item={item} />
                  <div className="ws-card__body">
                    <h3>{item.name}</h3>
                    <p className="ws-card__sub">
                      {owned ? (item.price ? 'Owned' : 'Included') : (
                        <>
                          <Icon name="chips" size={14} /> {item.price}
                          {rank < item.rank && <span> · Rank {item.rank}</span>}
                        </>
                      )}
                    </p>
                  </div>
                  {owned ? (
                    <button type="button" className="btn btn-secondary ws-btn" aria-pressed={active} onClick={() => {
                        audio.play('button');
                        equipItem(item.id);
                      }}>
                      <span className="sr-only">{item.name}: </span>
                      {active ? <><Icon name="check" size={16} /> In use</> : 'Use'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      id={`buy-${item.id}`}
                      className="btn btn-primary ws-btn"
                      aria-label={`Buy ${item.name}`}
                      aria-disabled={rank < item.rank || short > 0 || undefined}
                      aria-describedby={rank < item.rank || short > 0 ? `why-${item.id}` : undefined}
                      onClick={() => {
                        if (rank < item.rank) refuse(`${item.name} needs rank ${item.rank}`);
                        else if (short > 0) refuse(`Not enough chips for ${item.name}: ${short} more needed`);
                        else setConfirming(item.id);
                      }}
                    >
                      Buy
                    </button>
                  )}
                  {!owned && (rank < item.rank || short > 0) && (
                    <span id={`why-${item.id}`} className="sr-only">
                      {rank < item.rank ? `Requires rank ${item.rank}` : `${short} more chips needed`}
                    </span>
                  )}
                  {confirming === item.id && <Confirm item={item} onCancel={() => setConfirming(null)} onConfirm={() => confirmBuy(item)} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
