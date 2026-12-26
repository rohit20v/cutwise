import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { CATALOG, SLOTS, type Item } from '../../../game/meta/catalog';
import { getProvider, subscribeAds } from '../../../game/ads/ads';
import { watchForItem } from '../../../game/ads/flows';
import { buyItem, equipItem, refreshRentals } from '../../../game/meta/meta';
import { rankForXp } from '../../../game/meta/rank';
import { isOwned, isRented } from '../../../game/meta/shop';
import type { MetaState } from '../../../game/meta/state';
import { useDialog } from '../../../hooks/useDialog';
import { audio } from '../../../game/audio/AudioManager';
import { Icon } from '../Icon';
import { rejectFeedback } from '../ads/reject';
import { Preview, UnlockReveal, type Reveal } from './UnlockReveal';
import '../../../styles/ads.css';

/** "23 h" / "40 min": coarse on purpose; recomputed on render, never on a timer. */
export function formatLeft(ms: number): string {
  return ms >= 3_600_000 ? `${Math.floor(ms / 3_600_000)} h` : `${Math.max(1, Math.ceil(ms / 60_000))} min`;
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
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [note, setNote] = useState<{ id: string; text: string; k: number } | null>(null);
  const provider = useSyncExternalStore(subscribeAds, getProvider);
  // No provider (the shipped default): the shop shows chip prices only, no ad UI at all.
  const adsOn = provider.name !== 'none';
  const now = Date.now();
  // Expire finished rentals whenever the shop opens.
  useEffect(refreshRentals, []);
  const rank = rankForXp(meta.xp);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 2500);
    return () => clearTimeout(t);
  }, [note]);
  const refuse = (el: HTMLElement, id: string, text: string, spoken = text) => {
    announce(spoken);
    rejectFeedback(el);
    setNote((n) => ({ id, text, k: (n?.k ?? 0) + 1 }));
  };
  const closeReveal = (id: string) => {
    setReveal(null);
    requestAnimationFrame(() => document.getElementById(`use-${id}`)?.focus({ preventScroll: true }));
  };

  const confirmBuy = (item: Item) => {
    setConfirming(null);
    const r = buyItem(item.id);
    if (!r.ok) return announce('Purchase failed');
    const titles = r.achievements.map((a) => a.title);
    announce([`Bought and equipped ${item.name}`, ...titles.map((t) => `Achievement unlocked: ${t}`)].join('. '));
    setReveal({ item, chips: [r.meta.chips + item.price, r.meta.chips], equipped: true, achievements: titles });
  };

  const watch = async (item: Item) => {
    audio.play('button');
    setWatching(item.id);
    const r = await watchForItem(item.id);
    setWatching(null);
    if (r.outcome === 'dismissed') return announce('The ad was closed early, so nothing was unlocked');
    if (r.outcome !== 'rewarded') return announce('No ad is available right now');
    if (r.rented) {
      announce(`${item.name} unlocked for ${item.unlock?.kind === 'rental' ? item.unlock.hours : 0} hours and equipped`);
      setReveal({ item, rented: true, equipped: true, achievements: [] });
    } else if (r.owned) {
      announce(`${item.name} unlocked for good`);
      setReveal({ item, equipped: false, achievements: [] });
    } else {
      audio.play('coin');
      announce(`${item.name}: ${r.watched} of ${r.total} ads watched`);
    }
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
              const u = adsOn ? item.unlock : undefined;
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
                      <button type="button" id={`use-${item.id}`} className="btn btn-secondary ws-btn" aria-pressed={active} onClick={() => {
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
                        onClick={(e) => {
                          if (lowRank) refuse(e.currentTarget, item.id, `Unlocks at rank ${item.rank}`, `${item.name} needs rank ${item.rank}`);
                          else if (!adReady) refuse(e.currentTarget, item.id, 'Ads aren’t available right now');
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
                        onClick={(e) => {
                          if (lowRank) refuse(e.currentTarget, item.id, `Unlocks at rank ${item.rank}`, `${item.name} needs rank ${item.rank}`);
                          else if (short > 0) refuse(e.currentTarget, item.id, `Need ${short} more chips`, `Not enough chips for ${item.name}: ${short} more needed`);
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
                  {note?.id === item.id && (
                    <p key={note.k} className="ws-note" aria-hidden="true">
                      {note.text}
                    </p>
                  )}
                  {confirming === item.id && <Confirm item={item} onCancel={() => setConfirming(null)} onConfirm={() => confirmBuy(item)} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {reveal && (
        <UnlockReveal
          reveal={reveal}
          onUse={() => {
            audio.play('button');
            equipItem(reveal.item.id);
            closeReveal(reveal.item.id);
          }}
          onClose={() => closeReveal(reveal.item.id)}
        />
      )}
    </>
  );
}
