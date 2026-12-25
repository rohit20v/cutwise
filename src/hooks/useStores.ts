import { useSyncExternalStore } from 'react';
import type { GameEngine } from '../game/engine/GameEngine';
import type { EngineSummary } from '../game/engine/GameState';
import { progress, type ProgressData } from '../game/progression/ProgressManager';

/** Discrete engine state for React. Never updates during pointer moves. */
export function useEngineSummary(engine: GameEngine): EngineSummary {
  return useSyncExternalStore(engine.subscribe, engine.getSummary);
}

export function useProgress(): ProgressData {
  return useSyncExternalStore(progress.subscribe, progress.getData);
}
