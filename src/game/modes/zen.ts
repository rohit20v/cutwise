/**
 * Zen: endless calm planks. No par pressure, no clock. Difficulty drifts gently with how the
 * player is doing: it never jumps by more than half a step.
 */
import { generatePuzzle } from './generator';
import { ZEN_MAX, ZEN_MIN } from './store';

/** Chips per newly finished plank. Deliberately low: Zen is for unwinding, not farming. */
export const ZEN_CHIPS = 2;

/** Next difficulty: +0.5 after a clean three-star solve, −0.5 after a one-star or hinted one, else unchanged. */
export function zenNext(level: number, stars: 1 | 2 | 3, hintsUsed: number): number {
  const delta = stars === 3 && hintsUsed === 0 ? 0.5 : stars === 1 || hintsUsed > 0 ? -0.5 : 0;
  return Math.min(ZEN_MAX, Math.max(ZEN_MIN, level + delta));
}

export function makeZen(seed: number, level: number, n: number) {
  return generatePuzzle(seed, level, { name: `Plank ${n}`, id: `zen-${seed >>> 0}` }).level;
}
