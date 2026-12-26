import { useState, useSyncExternalStore } from 'react';
import { MAX_LEVELS, type CustomLevel } from '../../../game/editor/model';
import { deleteLevel, duplicateLevel, getLevels, subscribe } from '../../../game/editor/store';
import { audio } from '../../../game/audio/AudioManager';
import { Icon } from '../Icon';
import { Confirm, MiniPreview, ShareButton } from './Parts';

interface Props {
  onPlay: (id: string) => void;
  onEdit: (id: string) => void;
  onNew: () => void;
  announce: (text: string) => void;
}

export function MyLevels({ onPlay, onEdit, onNew, announce }: Props) {
  const levels = useSyncExternalStore(subscribe, getLevels);
  const [doomed, setDoomed] = useState<CustomLevel | null>(null);
  const tap = (fn: () => void) => () => {
    audio.play('button');
    fn();
  };

  return (
    <section className="mylevels" aria-labelledby="mylevels-h">
      <div className="mylevels__head">
        <h2 id="mylevels-h">My levels <span className="tabular">{levels.length}/{MAX_LEVELS}</span></h2>
        <button type="button" className="btn btn-secondary" onClick={tap(onNew)}>
          <Icon name="plus" size={18} /> New level
        </button>
      </div>
      {levels.length === 0 ? (
        <p className="editor__empty">Nothing here yet. Draw a plank and a target, solve it once to verify it, and it lands here.</p>
      ) : (
        <ul className="mylevels__list">
          {levels.map((l) => (
            <li key={l.id} className="lvl" aria-label={l.name}>
              <MiniPreview level={l} />
              <div className="lvl__body">
                <h3>{l.name}</h3>
                <p className="lvl__meta">
                  {l.verified ? (
                    <span className="badge badge--ok"><Icon name="check" size={14} /> Verified</span>
                  ) : (
                    <span className="badge">Draft</span>
                  )}
                  {l.verified && <span>Par {l.parCuts} {l.parCuts === 1 ? 'cut' : 'cuts'}</span>}
                  {l.best > 0 && <span className="tabular">Best {l.best}</span>}
                </p>
                <div className="lvl__actions">
                  {l.verified && (
                    <button type="button" className="btn btn-primary" aria-label={`Play ${l.name}`} onClick={tap(() => onPlay(l.id))}>
                      <Icon name="play" size={18} /> Play
                    </button>
                  )}
                  <button type="button" className="btn btn-secondary" aria-label={`Edit ${l.name}`} onClick={tap(() => onEdit(l.id))}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-label={`Duplicate ${l.name}`}
                    onClick={tap(() => announce(duplicateLevel(l.id) ? `${l.name} duplicated` : `Could not duplicate: the library holds at most ${MAX_LEVELS} levels`))}
                  >
                    Duplicate
                  </button>
                  <button type="button" className="btn btn-ghost" aria-label={`Delete ${l.name}`} onClick={tap(() => setDoomed(l))}>
                    <Icon name="trash" size={18} /> Delete
                  </button>
                  <ShareButton />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {doomed && (
        <Confirm
          title={`Delete “${doomed.name}”?`}
          body="This removes the level and its best score from this device. It cannot be undone."
          action="Delete"
          onNo={() => setDoomed(null)}
          onYes={() => {
            deleteLevel(doomed.id);
            announce(`${doomed.name} deleted`);
            setDoomed(null);
          }}
        />
      )}
    </section>
  );
}
