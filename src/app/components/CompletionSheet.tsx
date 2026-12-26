import { useId, useRef } from 'react';
import { audio } from '../../game/audio/AudioManager';
import type { Rewards } from '../../game/meta/meta';
import type { SessionAction } from '../session';
import type { LevelResult } from '../../game/engine/scoring';
import type { LevelDef } from '../../game/levels/levelTypes';
import { useDialog } from '../../hooks/useDialog';
import { Icon } from './Icon';
import { Medal } from './Medal';

export interface CompletionInfo {
  result: LevelResult;
  newBest: boolean;
  previousBest: number;
  /** Chips/XP/streak/achievements granted for this completion (meta). */
  rewards: Rewards | null;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const units = (v: number) => (Math.abs(v - Math.round(v)) < 0.01 ? String(Math.round(v)) : v.toFixed(1));

export function CompletionSheet({
  level,
  levelLabel,
  info,
  next,
  onReplay,
  exit,
  onWatchReplay,
  onWatchSolution,
}: {
  level: LevelDef;
  levelLabel: string;
  info: CompletionInfo;
  next: SessionAction | null;
  onReplay: () => void;
  exit: SessionAction;
  /** Ghost replay of the player's own solution (shown when provided). */
  onWatchReplay?: () => void;
  /** Replay of the intended solution (shown when provided). */
  onWatchSolution?: () => void;
}) {
  const r = info.result;
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // Level is solved: there is nothing to "dismiss" back to, so Escape is deliberately ignored.
  useDialog(ref, { initialFocus: '[data-autofocus]' });
  const tap = (fn: () => void) => () => {
    audio.play('button');
    fn();
  };
  const headline = r.underPar ? 'Better than the book' : r.stars === 3 ? (r.wasteArea === 0 ? 'Flawless' : 'Clean work') : r.stars === 2 ? 'Nicely done' : 'Solved';

  return (
    <div className="scrim">
      <div ref={ref} className="sheet complete dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="eyebrow">
          Level {levelLabel} · {level.name}
        </div>
        <h2 id={titleId} style={{ marginTop: 6 }}>
          <span className="sr-only">Level complete. </span>
          {headline}
        </h2>
        <div className="complete__stars" role="img" aria-label={`${r.stars} of 3 stars`}>
          {[0, 1, 2].map((i) => (
            <Icon key={i} name="star" filled className={i < r.stars ? 'on' : ''} />
          ))}
        </div>
        {r.underPar && (
          <div className="complete__medal" data-testid="under-par">
            <Medal size="lg" animate decorative />
            <p>
              <strong>Under par</strong> — you beat the designers' {r.parCuts}-cut solution with {r.cuts}.
            </p>
          </div>
        )}
        <div className="complete__score tabular" data-testid="score">
          {r.score}
        </div>
        {info.newBest && info.previousBest > 0 && <div className="complete__best">New best</div>}

        <div className="stats">
          <div className="stat">
            <div className="stat__value tabular">
              {r.cuts}
              <span style={{ color: 'var(--text-3)', fontWeight: 500 }}> / {r.parCuts}</span>
            </div>
            <div className="stat__label">Cuts</div>
            <div className="stat__note">{r.underPar ? `${r.parCuts - r.cuts} under par` : r.cuts <= r.parCuts ? 'at par' : `${r.cuts - r.parCuts} over par`}</div>
          </div>
          <div className="stat">
            <div className="stat__value tabular">{pct(r.efficiency)}</div>
            <div className="stat__label">Wood used</div>
            <div className="stat__note">
              {units(r.usedArea)} of {units(r.plankArea)} u²
            </div>
          </div>
          <div className="stat">
            <div className="stat__value tabular">{pct(r.wastePct)}</div>
            <div className="stat__label">Waste</div>
            <div className="stat__note">{r.wasteArea === 0 ? 'zero offcuts' : `${units(r.wasteArea)} u² offcut`}</div>
          </div>
        </div>
        <p className="score-explain">Score = 500 for a correct build + up to 300 for cuts at par + up to 200 for wood used{r.underPar ? ', + 150 under-par bonus' : ''}.</p>

        <div className="sheet__actions">
          {next && (
            <button className="btn btn-primary btn-block" onClick={tap(next.run)} data-autofocus>
              {next.label}
            </button>
          )}
          {(onWatchReplay || onWatchSolution) && (
            <div className="sheet__row">
              {onWatchReplay && (
                <button className="btn btn-ghost" onClick={tap(onWatchReplay)}>
                  <Icon name="play" size={16} /> My cuts
                </button>
              )}
              {onWatchSolution && (
                <button className="btn btn-ghost" onClick={tap(onWatchSolution)}>
                  <Icon name="play" size={16} /> Solution
                </button>
              )}
            </div>
          )}
          <div className="sheet__row">
            <button className="btn btn-secondary" onClick={tap(onReplay)}>
              Replay
            </button>
            <button className="btn btn-secondary" onClick={tap(exit.run)}>
              {exit.label}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
