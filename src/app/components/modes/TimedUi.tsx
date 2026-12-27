import { useRef, useSyncExternalStore, type ComponentType } from 'react';
import { audio } from '../../../game/audio/AudioManager';
import type { GameEngine } from '../../../game/engine/GameEngine';
import { PRICES, SECOND_CHANCE_MS } from '../../../game/boosters/ids';
import { useDialog } from '../../../hooks/useDialog';
import { Offer } from '../boosters/Offer';
import type { RunState, TimedRun } from './timedRun';

export const formatClock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

type EngineProps = { engine: GameEngine };
const useRun = (run: TimedRun): RunState => useSyncExternalStore(run.subscribe, run.get);

/** Status chips beside Cuts/Pieces. The ticking clock is not announced; milestones are. */
export function Hud(run: TimedRun): ComponentType<EngineProps> {
  return function TimedHud() {
    const s = useRun(run);
    const low = !s.relaxed && s.ms <= 10_000;
    return (
      <>
        <span className={`chip tabular modes-clock ${low ? 'chip--over' : ''}`} role="timer" aria-live="off" aria-label={s.relaxed ? 'Time played' : 'Time left'} data-testid="clock">
          <strong>{formatClock(s.relaxed ? s.ms + 999 : s.ms)}</strong>
        </span>
        {low && (
          <span className="chip chip--over">
            <strong>Hurry</strong>
          </span>
        )}
        <span className="chip tabular" data-testid="run-count">
          {s.kind === 'rush' ? (
            <>
              Streak <strong>{s.streak}</strong>
            </>
          ) : s.kind === 'speedcut' ? (
            <>
              Score <strong>{s.score}</strong>
            </>
          ) : (
            <>
              Solved <strong>{s.solved}</strong>
            </>
          )}
        </span>
        {/* Solved: the next puzzle is on its way, so there is nothing to skip. */}
        <button
          type="button"
          className="chip modes-skip"
          disabled={s.pending || s.over}
          onClick={() => {
            audio.play('button');
            run.skip();
          }}
        >
          Skip{s.relaxed ? '' : s.kind === 'timeattack' ? ' −10s' : ' −5s'}
        </button>
        {s.relaxed && (
          <button
            type="button"
            className="chip modes-skip"
            data-testid="finish-run"
            disabled={s.over}
            onClick={() => {
              audio.play('button');
              run.finishRelaxed();
            }}
          >
            Finish run
          </button>
        )}
        <span className="sr-only" role="status">
          {s.announcement}
        </span>
        {s.kind === 'speedcut' && <span className="speed-wipe" aria-hidden="true" />}
      </>
    );
  };
}

/** "Time's up" panel inside the board. */
export function Overlay(run: TimedRun): ComponentType<EngineProps> {
  return function TimedOverlay() {
    const s = useRun(run);
    const ref = useRef<HTMLDivElement>(null);
    if (!s.over) return null;
    return <TimesUp run={run} s={s} panel={ref} />;
  };
}

function TimesUp({ run, s, panel }: { run: TimedRun; s: RunState; panel: React.RefObject<HTMLDivElement | null> }) {
  useDialog(panel, { initialFocus: '[data-autofocus]' });
  const rush = s.kind === 'rush';
  const speed = s.kind === 'speedcut';
  return (
    <div className="modes-over">
      <div ref={panel} className="modes-over__panel" role="alertdialog" aria-modal="true" aria-labelledby="modes-over-title" tabIndex={-1}>
        <h2 id="modes-over-title">{s.relaxed ? 'Run finished' : 'Time’s up'}</h2>
        <div className="modes-over__score tabular" data-testid="run-score">
          {speed ? s.score : s.solved}
        </div>
        <p className="modes-over__label">
          {speed ? `${s.score === 1 ? 'point' : 'points'} · ${s.solved} ${s.solved === 1 ? 'plank' : 'planks'}, ${s.atPar} at par` : s.solved === 1 ? 'puzzle solved' : 'puzzles solved'}
        </p>
        <p className="modes-over__best" data-testid="run-best">
          {s.newBest && s.score > 0 ? 'New best' : `Best ${s.best}`}
          {rush && s.bestStreak > 0 ? ` · longest streak ${s.bestStreak}` : ''}
        </p>
        {speed && !!s.paid && <p className="modes-over__best" data-testid="run-paid">+{s.paid} wood chips</p>}
        {speed && s.relaxed && <p className="modes-over__best">Relaxed runs set no record and pay no chips.</p>}
        {!speed && !s.relaxed && !s.chanceUsed && (
          <div className="modes-over__chance">
            <p className="ad-sheet__text">Need a few more seconds? Add {SECOND_CHANCE_MS / 1000} and finish this puzzle. Once per run.</p>
            <Offer
              placement="second-chance"
              price={PRICES.secondChance}
              adLabel={`Watch an ad for +${SECOND_CHANCE_MS / 1000} seconds`}
              payLabel={`+${SECOND_CHANCE_MS / 1000} seconds · ${PRICES.secondChance} wood chips`}
              focusOnMount
              onGranted={() => run.secondChance()}
            />
          </div>
        )}
        <div className="sheet__actions">
          <button className={`btn btn-block ${speed || s.chanceUsed || s.relaxed ? 'btn-primary' : 'btn-secondary'}`} data-autofocus onClick={() => run.again()}>
            Play again
          </button>
          <button className="btn btn-secondary btn-block" onClick={() => run.exit()}>
            {speed ? 'Modes' : 'Home'}
          </button>
        </div>
      </div>
    </div>
  );
}
