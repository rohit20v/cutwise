import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
  const root = useRef<HTMLElement>(null);
  /** Where focus goes once the list has changed: the list position the acted-on item had, or its own Duplicate button. */
  const refocus = useRef<{ index: number; id?: string } | null>(null);
  const tap = (fn: () => void) => () => {
    audio.play('button');
    fn();
  };

  useEffect(() => {
    const r = refocus.current;
    if (!r || !root.current) return;
    refocus.current = null;
    const items = [...root.current.querySelectorAll<HTMLElement>('.lvl')];
    const same = r.id ? root.current.querySelector<HTMLElement>(`[data-level="${r.id}"] [data-act="duplicate"]`) : null;
    const el = same ?? (items[r.index] ?? items[r.index - 1])?.querySelector<HTMLElement>('button') ?? root.current.querySelector<HTMLElement>('[data-new]');
    el?.focus();
  }, [levels]);

  return (
    <section ref={root} className="mylevels" aria-labelledby="mylevels-h">
      <div className="mylevels__head">
        <h2 id="mylevels-h">My levels <span className="tabular">{levels.length}/{MAX_LEVELS}</span></h2>
        <button type="button" className="btn btn-secondary" data-new onClick={tap(onNew)}>
          <Icon name="plus" size={18} /> New level
        </button>
      </div>
      {levels.length === 0 ? (
        <p className="editor__empty">Nothing here yet. Draw a plank and a target, solve it once to verify it, and it lands here.</p>
      ) : (
        <ul className="mylevels__list">
          {levels.map((l, index) => (
            <li key={l.id} className="lvl" aria-label={l.name} data-level={l.id}>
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
                    data-act="duplicate"
                    onClick={tap(() => {
                      refocus.current = { index, id: l.id };
                      announce(duplicateLevel(l.id) ? `${l.name} duplicated` : `Could not duplicate: the library holds at most ${MAX_LEVELS} levels`);
                    })}
                  >
                    Duplicate
                  </button>
                  <button type="button" className="btn btn-ghost" aria-label={`Delete ${l.name}`} onClick={tap(() => {
                    refocus.current = { index };
                    setDoomed(l);
                  })}>
                    <Icon name="trash" size={18} /> Delete
                  </button>
                  <ShareButton name={l.name} />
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
          onNo={() => {
            refocus.current = null;
            setDoomed(null);
          }}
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
