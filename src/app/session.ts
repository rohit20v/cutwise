/**
 * A play session: what the game screen does around a level (saving, rewards, timers, navigation).
 * Campaign, commissions, time attack, rush and editor playtests all reuse GameScreen with their
 * own session.
 */
import type { ComponentType } from 'react';
import type { GameEngine } from '../game/engine/GameEngine';
import { getLevel, levelLabel, nextLevel } from '../game/levels/levelRegistry';
import type { LevelDef } from '../game/levels/levelTypes';
import { onLevelComplete, type PlayMode } from '../game/meta/meta';
import { progress } from '../game/progression/ProgressManager';
import type { CompletionInfo } from './components/CompletionSheet';

export interface SessionAction {
  label: string;
  run: () => void;
}

export interface GameSession {
  mode: PlayMode;
  /** Called once when the level is solved: persist and reward, return what the sheet shows. */
  complete: (engine: GameEngine) => CompletionInfo;
  next: SessionAction | null;
  replay: () => void;
  exit: SessionAction;
  /** Extra status chips beside Cuts/Pieces (timers, round counters…). */
  Hud?: ComponentType<{ engine: GameEngine }>;
  /** Extra layer inside the board (mode overlays such as "time's up"). */
  Overlay?: ComponentType<{ engine: GameEngine }>;
  /** Hints and the solution replay (off for timed modes). Default true. */
  hints?: boolean;
}

/** What a level start needs: the level, its display label and the session around it. */
export interface GameStart {
  level: LevelDef;
  /** Eyebrow above the level name, e.g. "Level 12", "Commission 4", "Round 3". */
  label: string;
  session: GameSession;
}

/** Rewards + persistence shared by modes that grant chips/XP. */
export function rewardCompletion(engine: GameEngine, mode: PlayMode, levelId = engine.level.id) {
  const result = engine.result!;
  return onLevelComplete({
    levelId,
    mode,
    result,
    hintsUsed: engine.stats.hintsUsed,
    perfectCuts: engine.stats.perfectCuts,
    maxCombo: engine.stats.maxCombo,
    seconds: (Date.now() - engine.stats.startedAt) / 1000,
  });
}

/** Campaign / round-log levels: progress is saved, rewards granted, next level offered. */
export function campaignStart(levelId: string, nav: { play: (id: string) => void; levels: () => void }): GameStart | null {
  const level = getLevel(levelId);
  if (!level) return null;
  const next = nextLevel(levelId);
  return {
    level,
    label: `Level ${levelLabel(levelId)}`,
    session: {
      mode: 'campaign',
      complete: (engine) => {
        const result = engine.result!;
        const previousBest = progress.level(level.id).bestScore;
        const { newBest } = progress.recordResult(level.id, result);
        return { result, newBest, previousBest, rewards: rewardCompletion(engine, 'campaign') };
      },
      next: next ? { label: 'Next level', run: () => nav.play(next.id) } : null,
      replay: () => nav.play(level.id),
      exit: { label: 'All levels', run: nav.levels },
    },
  };
}
