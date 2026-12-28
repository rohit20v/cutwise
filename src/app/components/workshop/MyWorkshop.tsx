import { memo, useEffect, useState, useSyncExternalStore } from 'react';
import { lowPower, subscribePower } from '../../../game/platform/power';
import { prefersReducedMotion } from '../../../hooks/motion';
import type { MetaState } from '../../../game/meta/state';
import { ART, SCENE_H, SCENE_W, SeasonProps, WindowBase, WindowGarland, WindowSeason } from './decorArt';
import { sceneTime, type SceneTime } from './season';
import { DECOR, DRAW_ORDER, earnedIds, loadSeen, saveSeen } from './decorItems';

type Mark = 'on' | 'off' | 'new';

/** At most this many pieces play the settle at once; the rest just appear. */
const MAX_ANIMATED = 6;

const Scene = memo(function Scene({ marks, label, t, paused, saver }: { marks: Readonly<Record<string, Mark>>; label: string; t: SceneTime; paused: boolean; saver: boolean }) {
  let n = 0;
  return (
    <svg
      className={`dc-scene dc-${t.season}${t.evening ? ' dc-night' : ''}${paused ? ' dc-paused' : ''}${saver ? ' dc-saver' : ''}`}
      data-season={t.season}
      viewBox={`0 0 ${SCENE_W} ${SCENE_H}`} role="img"
      aria-label={label}
      focusable="false"
    >
      <rect className="dc-wall" width={SCENE_W} height={330} />
      <rect className="dc-floor" y={330} width={SCENE_W} height={SCENE_H - 330} />
      <path className="dc-seam" d="M0 396h400M0 468h400M0 546h400" />
      <rect className="dc-skirt" y={322} width={SCENE_W} height={8} />
      <WindowBase />
      <WindowSeason season={t.season} evening={t.evening} />
      {t.garland && <WindowGarland />}
      <SeasonProps t={t} />
      {DRAW_ORDER.map((id) => {
        const m = marks[id];
        const delay = m === 'new' ? n++ * 110 : 0;
        return (
          <g key={id} className={`dc dc-${m}`} data-decor={id} data-state={m} style={m === 'new' ? { animationDelay: `${delay}ms` } : undefined}>
            {ART[id]}
          </g>
        );
      })}
    </svg>
  );
});

export function MyWorkshop({ meta }: { meta: MetaState }) {
  const [earned] = useState(() => earnedIds(meta));
  /** Pieces earned since the player last looked, fixed for this visit so the settle plays once. */
  const [fresh] = useState(() => {
    const seen = new Set(loadSeen());
    const quiet = prefersReducedMotion();
    return new Set(quiet ? [] : earned.filter((id) => !seen.has(id)).slice(0, MAX_ANIMATED));
  });

  const [t] = useState(() => sceneTime(new Date()));
  const saver = useSyncExternalStore(subscribePower, lowPower);
  const [paused, setPaused] = useState(() => document.hidden);
  useEffect(() => {
    const on = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  useEffect(() => {
    saveSeen(earned);
  }, [earned]);

  const have = new Set(earned);
  const marks: Record<string, Mark> = {};
  for (const d of DECOR) marks[d.id] = !have.has(d.id) ? 'off' : fresh.has(d.id) ? 'new' : 'on';

  const total = DECOR.length;
  const label = `Your workshop scene in ${t.season}${t.evening ? ' evening' : ''}. ${earned.length} of ${total} pieces placed: ${DECOR.filter((d) => have.has(d.id))
    .map((d) => d.name)
    .join(', ') || 'none yet'}. The rest are chalk outlines.`;

  return (
    <section className="dc-wrap" aria-labelledby="dc-title">
      <div className="dc-head">
        <h2 id="dc-title" className="ws-section__title">
          My Workshop
        </h2>
        <p className="dc-count tabular">
          {earned.length} of {total} pieces
        </p>
      </div>
      <Scene marks={marks} label={label} t={t} paused={paused} saver={saver} />
      <ul className="dc-list">
        {DECOR.map((d) => (
          <li key={d.id} className={have.has(d.id) ? 'is-on' : 'is-off'}>
            <span className="dc-dot" aria-hidden="true" />
            <span className="dc-name">{d.name}</span>
            <span className="dc-sub">
              <span className="sr-only">{have.has(d.id) ? 'Placed. ' : 'Locked. '}</span>
              {have.has(d.id) ? d.placed : d.hint}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
