/**
 * A play session: what the game screen does around a level (saving, rewards, timers, navigation).
 * Campaign, commissions, time attack, rush and editor playtests all reuse GameScreen with their
 * own session.
 */
import type { ComponentType } from 'react';
import type { GameEngine } from '../game/engine/GameEngine';
import { bossChapter, levelLabel, nextLevelInfo } from '../game/levels/levelIndex';
import type { LevelDef } from '../game/levels/levelTypes';
import type { LevelResult } from '../game/engine/scoring';
import type { PlayMode, Rewards } from '../game/meta/meta';
import { UNDOS_PER_ATTEMPT } from '../game/meta/undos';
import { progress } from '../game/progression/ProgressManager';
import type { CompletionInfo } from './components/CompletionSheet';

export interface SessionAction {
  label: string;
  run: () => void;
}

export interface GameSession {
  mode: PlayMode;
  /**
   * Memory modes (Speed Cut): the target shows for `ms`, then fades to `alpha`. The clock starts once the
   * board is drawn and `delayMs` (an entry transition covering the board) has passed since the screen mounted.
   */
  targetReveal?: { ms: number; alpha: number; delayMs?: number };
  /** False when the session announces solves itself (Speed Cut's score): the game screen then stays quiet. Default true. */
  announceSolve?: boolean;
  /** Called once when the level is solved: persist and reward, return what the sheet shows. */
  complete: (engine: GameEngine) => CompletionInfo | Promise<CompletionInfo>;
  next: SessionAction | null;
  replay: () => void;
  exit: SessionAction;
  /** Called once when the game screen leaves this session (unmount), e.g. to stop a mode's clock. */
  onEnd?: () => void;
  /** Extra status chips beside Cuts/Pieces (timers, round counters…). */
  Hud?: ComponentType<{ engine: GameEngine }>;
  /** Extra layer inside the board (mode overlays such as "time's up"). */
  Overlay?: ComponentType<{ engine: GameEngine }>;
  /** Hints and the solution replay (off for timed modes). Default true. */
  hints?: boolean;
  /** Boosters (power-ups) in this session. Default true; Zen and other calm modes set false. */
  boosters?: boolean;
  /**
   * Undos per attempt (null = unlimited). Default: 2 in campaign, commissions and timed runs; unlimited for
   * 'custom' sessions (Zen, editor playtests) and for coached tutorial levels. The weekly plank opts in with 2.
   */
  undos?: number | null;
}

/** The undo allowance a session gives a level (see `GameSession.undos`). */
export const undoAllowanceFor = (session: GameSession, level: LevelDef): number | null =>
  session.undos !== undefined ? session.undos : session.mode === 'custom' || level.coach ? null : UNDOS_PER_ATTEMPT;

/** What a level start needs: the level, its display label and the session around it. */
export interface GameStart {
  level: LevelDef;
  /** Eyebrow above the level name, e.g. "Level 12", "Boss plank · Level 10", "Commission 4", "Round 3". */
  label: string;
  session: GameSession;
}

type MetaModule = typeof import('../game/meta/meta');
let metaModule: MetaModule | null = null;
const loadMeta = () => import('../game/meta/meta').then((m) => (metaModule = m));

/** Start loading the reward module (kept out of the initial bundle); GameScreen calls this on mount. */
export function preloadMeta() {
  void loadMeta().catch(() => {});
}

/** Apply `fn` to a value that may still be loading, staying synchronous when it is not. */
export function after<T, R>(v: T | Promise<T>, fn: (v: T) => R): R | Promise<R> {
  return v instanceof Promise ? v.then(fn) : fn(v);
}

/**
 * Rewards + persistence shared by modes that grant chips/XP. Synchronous once `preloadMeta` has
 * finished (a level takes seconds); otherwise waits for the module. Null if it fails to load.
 */
export function rewardCompletion(
  engine: GameEngine,
  mode: PlayMode,
  levelId = engine.level.id,
  result: LevelResult = engine.result!,
): Rewards | null | Promise<Rewards | null> {
  const pay = (m: MetaModule) =>
    m.onLevelComplete({
      golden: m.attemptOf(engine).golden,
      levelId,
      mode,
      result,
      hintsUsed: engine.stats.hintsUsed,
      perfectCuts: engine.stats.perfectCuts,
      onBeat: engine.stats.onBeat,
      maxCombo: engine.stats.maxCombo,
      seconds: (Date.now() - engine.stats.startedAt) / 1000,
      rotations: engine.stats.rotations,
      undos: engine.stats.undos,
    });
  return metaModule ? pay(metaModule) : loadMeta().then(pay, () => null);
}

/** Campaign / round-log levels: progress is saved, rewards granted, next level offered. */
export function campaignStart(level: LevelDef, nav: { play: (id: string) => void; levels: () => void }): GameStart {
  const next = nextLevelInfo(level.id);
  return {
    level,
    label: `${bossChapter(level.id) ? 'Boss plank · ' : ''}Level ${levelLabel(level.id)}`,
    session: {
      mode: 'campaign',
      complete: (engine) => {
        // Par Shield is settled by the reward module (kept out of the initial bundle); without it the raw result stands.
        const finish = (m: MetaModule | null): CompletionInfo | Promise<CompletionInfo> => {
          const { result, boost } = m ? m.settle(engine) : { result: engine.result!, boost: undefined };
          const previousBest = progress.level(level.id).bestScore;
          const { newBest } = progress.recordResult(level.id, result);
          return after(rewardCompletion(engine, 'campaign', level.id, result), (rewards) => ({ result, newBest, previousBest, rewards, boost }));
        };
        return metaModule ? finish(metaModule) : loadMeta().then(finish, () => finish(null));
      },
      next: next ? { label: 'Next level', run: () => nav.play(next.id) } : null,
      replay: () => nav.play(level.id),
      exit: { label: 'All levels', run: nav.levels },
    },
  };
}
