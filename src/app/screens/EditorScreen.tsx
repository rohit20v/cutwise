import { useEffect, useState } from 'react';
import { audio } from '../../game/audio/AudioManager';
import { area } from '../../game/geometry/area';
import { EMPTY_LAYER, MATERIALS, type CustomMaterial, type Layer } from '../../game/editor/model';
import { blankDraft, editorState, findLevel, fromSaved, saveDraft, type Working } from '../../game/editor/store';
import { validateDraft, type LayerName } from '../../game/editor/validate';
import type { Nav } from '../App';
import { Board, type Tool } from '../components/editor/Board';
import { MyLevels } from '../components/editor/MyLevels';
import { ShareButton } from '../components/editor/Parts';
import { playSaved, playtest } from '../components/editor/sessions';
import { Icon } from '../components/Icon';
import { IconButton, TopBar } from '../components/Common';
import { LiveRegion, useAnnouncer } from '../components/LiveRegion';
import '../../styles/editor.css';

const HELP =
  'Arrow keys move the cursor by half a unit, Shift with an arrow by two. Enter places a corner; Enter on corner 1 closes the shape; Enter on a corner picks it up, arrows move it, Enter drops it. Delete removes a corner. Square brackets jump between corners. Pointer works too: drag a corner to move it, or tap a corner to pick it up and tap again where it should go. Tap an edge of a closed shape to add a corner.';

const fmt = (v: number) => (Math.abs(v - Math.round(v)) < 0.01 ? String(Math.round(v)) : v.toFixed(1));

export function EditorScreen({ nav }: { nav: Nav }) {
  const [draft, setDraft] = useState<Working>(editorState.draft);
  const [view, setView] = useState(editorState.view);
  const [active, setActive] = useState<LayerName>('plank');
  const [tool, setTool] = useState<Tool>('rect');
  const { message, announce } = useAnnouncer(250);

  useEffect(() => {
    editorState.draft = draft;
    editorState.view = view;
  }, [draft, view]);
  useEffect(() => {
    if (draft.notice) announce(draft.notice, 'notice');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const issues = validateDraft(draft.plank, draft.target);
  const ready = issues.length === 0;
  const closed = draft.plank.closed && draft.target.closed;
  const tap = (fn: () => void) => () => {
    audio.play('button');
    fn();
  };

  const setLayer = (name: LayerName, layer: Layer) => setDraft((d) => ({ ...d, [name]: layer, verified: false, parCuts: 0, solution: [], notice: null }));
  const setMaterial = (material: CustomMaterial) => setDraft((d) => ({ ...d, material }));

  const open = (d: Working) => {
    setDraft(d);
    setActive('plank');
    setView('draw');
  };

  const save = () => {
    if (!closed) return announce('Close both shapes before saving', 'save');
    const copy = { ...draft };
    const saved = saveDraft(copy);
    if (!saved) return announce('Could not save: the library is full or storage is unavailable', 'save');
    setDraft(copy);
    announce(`${saved.name} saved${saved.verified ? ' and verified' : ' as a draft'}`, 'save');
  };

  const startPlaytest = () => {
    if (!ready) return announce(`Not ready to playtest. ${issues[0].text}`, 'save');
    playtest(nav, { ...draft, name: draft.name.trim() || 'Untitled' });
  };

  const pA = draft.plank.closed ? area(draft.plank.pts) : 0;
  const tA = draft.target.closed ? area(draft.target.pts) : 0;

  const seg = <T extends string>(label: string, value: T, options: { value: T; text: string; swatch?: string }[], onPick: (v: T) => void) => (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="seg__btn" aria-pressed={value === o.value} onClick={tap(() => onPick(o.value))}>
          {o.swatch && <i className={`swatch shape--${o.swatch}`} aria-hidden="true" />}
          {o.text}
        </button>
      ))}
    </div>
  );

  return (
    <main className="screen editor">
      <TopBar left={<IconButton icon="back" label="Back" onClick={nav.home} />} title={<h1>Create</h1>} />
      <LiveRegion message={message} />
      <div className="seg editor__views" role="group" aria-label="Section">
        <button type="button" className="seg__btn" aria-pressed={view === 'draw'} onClick={tap(() => setView('draw'))}>
          <Icon name="pencil" size={18} /> Design
        </button>
        <button type="button" className="seg__btn" aria-pressed={view === 'levels'} onClick={tap(() => setView('levels'))}>
          <Icon name="book" size={18} /> My levels
        </button>
      </div>

      <div className="editor__scroll">
        {view === 'levels' ? (
          <MyLevels
            announce={announce}
            onNew={() => open(blankDraft())}
            onEdit={(id) => {
              const l = findLevel(id);
              if (l) open(fromSaved(l));
            }}
            onPlay={(id) => {
              if (!playSaved(nav, id)) announce('That level could not be verified any more, so it is a draft again. Open it and playtest it to verify', 'save');
            }}
          />
        ) : (
          <div className="editor__grid">
            <div className="editor__board">
              <Board
                plank={draft.plank}
                target={draft.target}
                material={draft.material}
                active={active}
                tool={tool}
                onLayer={setLayer}
                announce={announce}
                describedBy="editor-help"
              />
              <details className="editor__help">
                <summary>Keyboard and touch help</summary>
                <p id="editor-help">{HELP}</p>
              </details>
            </div>

            <div className="editor__panel">
              <label className="field">
                <span>Name</span>
                <input
                  type="text"
                  value={draft.name}
                  maxLength={32}
                  placeholder="Untitled"
                  autoComplete="off"
                  onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value.replace(/[\u0000-\u001f<>]/g, '') }))}
                />
              </label>
              {seg<CustomMaterial>('Material', draft.material, MATERIALS.map((m) => ({ value: m, text: m[0].toUpperCase() + m.slice(1), swatch: m })), setMaterial)}
              {seg<LayerName>('Layer to draw', active, [{ value: 'plank', text: 'Plank' }, { value: 'target', text: 'Target' }], setActive)}
              {seg<Tool>('Tool', tool, [{ value: 'rect', text: 'Rectangle' }, { value: 'poly', text: 'Polygon' }], setTool)}
              <div className="editor__row">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={tap(() => {
                    setLayer(active, EMPTY_LAYER);
                    announce(`${active} cleared`, 'act');
                  })}
                >
                  <Icon name="trash" size={18} /> Clear {active}
                </button>
              </div>

              <section className="checks" aria-labelledby="checks-h">
                <h2 id="checks-h">Checks</h2>
                {ready ? (
                  <p className="checks__ok"><Icon name="check" size={16} /> Ready: plank area {fmt(pA)}, target area {fmt(tA)}</p>
                ) : (
                  <ul id="checks-list">
                    {issues.map((i) => (
                      <li key={i.text}>{i.text}</li>
                    ))}
                  </ul>
                )}
                <p className={draft.verified ? 'checks__ok' : 'checks__note'}>
                  {draft.verified ? (
                    <>
                      <Icon name="check" size={16} /> <strong>Verified</strong>: solved in {draft.parCuts} {draft.parCuts === 1 ? 'cut' : 'cuts'}
                    </>
                  ) : (
                    'Not verified. Playtest it and solve it once to make it playable from My levels.'
                  )}
                </p>
                {draft.notice && <p className="checks__warn" role="note">{draft.notice}</p>}
              </section>

              <div className="editor__actions">
                <button type="button" className="btn btn-primary" aria-disabled={!ready} aria-describedby={ready ? undefined : 'checks-list'} onClick={tap(startPlaytest)}>
                  <Icon name="play" size={18} /> Playtest
                </button>
                <button type="button" className="btn btn-secondary" aria-disabled={!closed} aria-describedby={closed ? undefined : 'checks-list'} onClick={tap(save)}>
                  Save
                </button>
                <ShareButton name={draft.name.trim() || 'this level'} />
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
