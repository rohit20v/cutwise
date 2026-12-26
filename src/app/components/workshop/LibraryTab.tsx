import { SPECIES, speciesState, swatch, type SpeciesState } from '../../../game/meta/library';
import type { MetaState } from '../../../game/meta/state';

const LABEL: Record<SpeciesState, string> = { equipped: 'In use', owned: 'Owned', met: 'Met in play', locked: 'Not found yet' };

export function LibraryTab({ meta }: { meta: MetaState }) {
  const states = SPECIES.map((s) => speciesState(s, meta));
  const found = states.filter((s) => s !== 'locked').length;
  return (
    <>
      <h2 className="sr-only">Wood library</h2>
      <p className="ws-lede">
        {found} of {SPECIES.length} species found. Clear levels to meet the everyday woods, buy the rest in the shop.
      </p>
      <ul className="ws-list ws-list--library">
        {SPECIES.map((s, i) => {
          const state = states[i];
          const known = state !== 'locked';
          return (
            <li key={s.id} className="ws-card ws-card--library" data-locked={!known || undefined}>
              {known ? <img className="ws-preview ws-preview--wood" src={swatch(s.id)} alt="" width={56} height={56} /> : <span className="ws-preview ws-preview--empty" aria-hidden="true" />}
              <div className="ws-card__body">
                <h3>{known ? s.name : 'Unknown species'}</h3>
                <p className="ws-card__sub">{LABEL[state]}</p>
                <p className="ws-card__text">{known ? s.fact : s.shop ? 'Available in the shop.' : 'Clear a level that uses it.'}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
