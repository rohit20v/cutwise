/**
 * Speed Cut: 60 seconds, as many small planks as you can. Score = planks solved + 1 for each
 * solved in no more cuts than par. Each plank is generated from the run seed and round number,
 * so the next one can be prepared while the current one is played.
 */
import type { LevelDef } from '../levels/levelTypes';
import { generatePuzzle } from './generator';

export const SPEED_MS = 60_000;
/** Time taken off the clock by skipping a plank. */
export const SPEED_SKIP_MS = 5_000;
/** Pause between a solve and the next plank sliding in (the board is already solved and flashing). */
export const SPEED_ADVANCE_MS = 450;
/** Chips: 1 per plank solved, at most SPEED_CHIP_CAP a run, plus a bonus for beating an existing record. Relaxed runs pay nothing. */
export const SPEED_CHIP_PER = 1;
export const SPEED_CHIP_CAP = 12;
export const SPEED_BEST_BONUS = 3;

/** Difficulty climbs slowly: small planks, one cut at first, two from round 4. */
export function speedCutLevel(seed: number, round: number): LevelDef {
  const difficulty = Math.min(4, 1 + round * 0.2);
  return generatePuzzle(seed + round * 7919, difficulty, {
    recipe: 'cutout',
    cuts: round < 4 ? 1 : 2,
    name: 'Speed cut',
    id: `speedcut-${seed >>> 0}-${round}`,
  }).level;
}

/** Points for one solved plank: 1, or 2 when it took no more cuts than par. */
export const speedPoints = (cuts: number, parCuts: number) => (cuts <= parCuts ? 2 : 1);

export const speedChips = (solved: number, beatRecord: boolean) => Math.min(SPEED_CHIP_CAP, solved * SPEED_CHIP_PER) + (beatRecord ? SPEED_BEST_BONUS : 0);
