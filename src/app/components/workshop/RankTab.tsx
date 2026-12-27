import { MAX_RANK, rankProgress, RANK_TITLES, unlocksAtRank } from '../../../game/meta/rank';
import { equipTitle } from '../../../game/meta/meta';
import type { MetaState } from '../../../game/meta/state';
import { equippedTitleName, TITLES, titleUnlocked } from '../../../game/meta/titles';
import { Icon } from '../Icon';

export function RankTab({ meta }: { meta: MetaState }) {
  const p = rankProgress(meta.xp);
  const upcoming = Array.from({ length: MAX_RANK - p.rank }, (_, i) => p.rank + 1 + i)
    .map((rank) => ({ rank, items: unlocksAtRank(rank) }))
    .filter((u) => u.items.length)
    .slice(0, 4);
  return (
    <>
      <div className="ws-rank">
        <h2 className="ws-rank__title">
          Rank {p.rank} <span>{p.title}</span>
        </h2>
        {p.span ? (
          <>
            <div
              className="ws-bar"
              role="progressbar"
              aria-label={`Progress to rank ${p.rank + 1}, ${RANK_TITLES[p.rank]}`}
              aria-valuemin={0}
              aria-valuemax={p.span}
              aria-valuenow={p.into}
              aria-valuetext={`${p.into} of ${p.span} XP`}
            >
              <i style={{ width: `${(p.into / p.span) * 100}%` }} />
            </div>
            <p className="ws-rank__xp tabular" aria-hidden="true">
              {p.into} / {p.span} XP to rank {p.rank + 1}
            </p>
          </>
        ) : (
          <p className="ws-rank__xp">Top rank reached</p>
        )}
      </div>

      <dl className="ws-facts">
        <div>
          <dt>Streak</dt>
          <dd className="tabular">{meta.streak}</dd>
        </div>
        <div>
          <dt>Best streak</dt>
          <dd className="tabular">{meta.bestStreak}</dd>
        </div>
        <div>
          <dt>Chips earned</dt>
          <dd className="tabular">{meta.earned}</dd>
        </div>
        <div>
          <dt>Stamps</dt>
          <dd className="tabular">{meta.stamps.length}</dd>
        </div>
      </dl>
      <p className="ws-note">Streak counts levels in a row cleared for the first time with 3 stars.</p>

      <section className="ws-section" aria-labelledby="rank-title">
        <h2 id="rank-title" className="ws-section__title">
          Title
        </h2>
        <p className="ws-note" role="status">
          {equippedTitleName(meta) ? `Nameplate: ${equippedTitleName(meta)}` : 'No title on your nameplate. Pick one you have earned.'}
        </p>
        <ul className="title-pick">
          {[...TITLES].sort((a, b) => Number(titleUnlocked(meta, b.id)) - Number(titleUnlocked(meta, a.id))).map((t) => {
            const open = titleUnlocked(meta, t.id);
            const on = meta.title === t.id;
            return (
              <li key={t.id}>
                <button
                  type="button"
                  aria-pressed={open ? on : undefined}
                  aria-disabled={open ? undefined : true}
                  onClick={() => open && equipTitle(on ? '' : t.id)}
                >
                  <span>
                    {t.name}
                    <small>{open ? (on ? 'Equipped, tap to remove' : t.how) : `Locked: ${t.how}`}</small>
                  </span>
                  <Icon name={open ? (on ? 'check' : 'plus') : 'lock'} size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {upcoming.length > 0 && (
        <section className="ws-section" aria-labelledby="rank-next">
          <h2 id="rank-next" className="ws-section__title">
            Next unlocks
          </h2>
          <ul className="ws-list">
            {upcoming.map((u) => (
              <li key={u.rank} className="ws-card ws-card--plain">
                <div className="ws-card__body">
                  <h3>
                    Rank {u.rank} <span className="ws-muted">{RANK_TITLES[u.rank - 1]}</span>
                  </h3>
                  <p className="ws-card__text">{u.items.join(', ')}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
