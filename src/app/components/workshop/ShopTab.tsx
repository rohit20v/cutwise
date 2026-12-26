import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { CATALOG, SLOTS, type Item } from '../../../game/meta/catalog';
import { ThemeSwatch } from '../themes/ThemeSwatch';
import { getProvider, subscribeAds } from '../../../game/ads/ads';
import { watchForItem } from '../../../game/ads/flows';
import { buyItem, equipItem, refreshRentals } from '../../../game/meta/meta';
import { rankForXp } from '../../../game/meta/rank';
import { isOwned, isRented } from '../../../game/meta/shop';
import { swatch } from '../../../game/meta/library';
import type { MetaState } from '../../../game/meta/state';
import { useDialog } from '../../../hooks/useDialog';
import { audio } from '../../../game/audio/AudioManager';
import { Icon } from '../Icon';
import '../../../styles/ads.css';

/** "23 h" / "40 min": coarse on purpose; recomputed on render, never on a timer. */
export function formatLeft(ms: number): string {
  return ms >= 3_600_000 ? `${Math.floor(ms / 3_600_000)} h` : `${Math.max(1, Math.ceil(ms / 60_000))} min`;
}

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
  const [watching, setWatching] = useState<string | null>(null);
  const provider = useSyncExternalStore(subscribeAds, getProvider);
  const now = Date.now();
  // Expire finished rentals whenever the shop opens.
  useEffect(refreshRentals, []);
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

  const watch = async (item: Item) => {
    audio.play('button');
    setWatching(item.id);
    const r = await watchForItem(item.id);
    setWatching(null);
    if (r.outcome === 'dismissed') return announce('The ad was closed early, so nothing was unlocked');
    if (r.outcome !== 'rewarded') return announce('No ad is available right now');
    audio.play('coin');
    if (r.rented) announce(`${item.name} unlocked for ${item.unlock?.kind === 'rental' ? item.unlock.hours : 0} hours and equipped`);
    else if (r.owned) announce(`${item.name} unlocked for good`);
    else announce(`${item.name}: ${r.watched} of ${r.total} ads watched`);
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
              const forever = meta.owned.includes(item.id);
              const rented = !forever && isRented(meta, item.id, now);
              const owned = isOwned(meta, item.id, now);
              const active = meta.equipped[slot] === item.id;
              const short = item.price - meta.chips;
              const u = item.unlock;
              const watched = meta.adWatches[item.id] ?? 0;
              const adReady = provider.rewardedReady();
              const lowRank = rank < item.rank;
              const adBlocked = lowRank || !adReady || watching !== null;
              const adLabel = u?.kind === 'rental' ? `Watch an ad · ${u.hours} h` : u?.kind === 'ads' ? `Watch an ad (${watched} of ${u.watches})` : '';
              return (
                <li key={item.id} className="ws-card" data-active={active || undefined}>
                  <Preview item={item} />
                  <div className="ws-card__body">
                    <h3>{item.name}</h3>
                    <p className="ws-card__sub">
                      {owned ? (
                        rented ? (
                          `Rented · Ends in ${formatLeft((meta.rentals[item.id] ?? 0) - now)}`
                        ) : item.price || u ? (
                          'Owned'
                        ) : (
                          'Included'
                        )
                      ) : (
                        <>
                          {item.price > 0 && (
                            <>
                              <Icon name="chips" size={14} /> {item.price}
                            </>
                          )}
                          {u?.kind === 'ads' && <span>{item.price > 0 ? ' · ' : ''}{watched} of {u.watches} ads</span>}
                          {u?.kind === 'rental' && <span>{item.price > 0 ? ' · ' : ''}Free for {u.hours} h with an ad</span>}
                          {lowRank && <span> · Rank {item.rank}</span>}
                        </>
                      )}
                    </p>
                  </div>
                  <div className="ws-card__actions">
                    {owned && (
                      <button type="button" className="btn btn-secondary ws-btn" aria-pressed={active} onClick={() => {
                          audio.play('button');
                          equipItem(item.id);
                        }}>
                        <span className="sr-only">{item.name}: </span>
                        {active ? <><Icon name="check" size={16} /> In use</> : 'Use'}
                      </button>
                    )}
                    {u && !forever && (
                      <button
                        type="button"
                        id={`ad-${item.id}`}
                        className={`btn ws-btn ${owned ? 'btn-secondary' : 'btn-primary'}`}
                        aria-label={`${rented ? 'Extend with an ad' : adLabel}: ${item.name}`}
                        aria-disabled={adBlocked || undefined}
                        aria-describedby={adBlocked ? `why-ad-${item.id}` : undefined}
                        onClick={() => {
                          if (lowRank) refuse(`${item.name} needs rank ${item.rank}`);
                          else if (!adReady) refuse('Ads aren’t available right now');
                          else if (watching === null) void watch(item);
                        }}
                      >
                        {rented ? 'Renew · ad' : adLabel}
                      </button>
                    )}
                    {!owned && item.price > 0 && (
                      <button
                        type="button"
                        id={`buy-${item.id}`}
                        className={`btn ws-btn ${u ? 'btn-secondary' : 'btn-primary'}`}
                        aria-label={u ? `Buy ${item.name} for ${item.price} chips (forever)` : `Buy ${item.name}`}
                        aria-disabled={lowRank || short > 0 || undefined}
                        aria-describedby={lowRank || short > 0 ? `why-${item.id}` : undefined}
                        onClick={() => {
                          if (lowRank) refuse(`${item.name} needs rank ${item.rank}`);
                          else if (short > 0) refuse(`Not enough chips for ${item.name}: ${short} more needed`);
                          else setConfirming(item.id);
                        }}
                      >
                        {u ? `Buy · ${item.price}` : 'Buy'}
                      </button>
                    )}
                  </div>
                  {!owned && item.price > 0 && (lowRank || short > 0) && (
                    <span id={`why-${item.id}`} className="sr-only">
                      {lowRank ? `Requires rank ${item.rank}` : `${short} more chips needed`}
                    </span>
                  )}
                  {u && !forever && adBlocked && (
                    <span id={`why-ad-${item.id}`} className="sr-only">
                      {lowRank ? `Requires rank ${item.rank}` : !adReady ? 'Ads are not available right now' : 'An ad is already playing'}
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
