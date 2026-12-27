/**
 * In-level boosters: what each does, which are useful right now (contextual weighting), and the
 * geometry behind Laser Guide and X-Ray. Scoring/engine code is never touched: Par Shield and Golden
 * Saw are applied when the level is paid out (see app/session.ts).
 */
import { worldPolygon, type Piece } from '../engine/rules';
import { runSolution, solutionCutChords } from '../engine/solutionRunner';
import { pointOnBoundary, pointStrictlyInside } from '../geometry/polygon';
import { applyTransform } from '../geometry/transforms';
import type { Point, Polygon } from '../geometry/types';
import type { LevelDef } from '../levels/levelTypes';
import type { BoosterId } from './ids';

export const BOOSTER_INFO: Record<BoosterId, { name: string; text: string }> = {
  laser: { name: 'Laser Guide', text: 'Shows the exact next cut until you make it.' },
  xray: { name: 'X-Ray', text: 'Outlines where the finished pieces sit for 3 seconds.' },
  shield: { name: 'Par Shield', text: 'One cut over par won’t cost you stars on this level.' },
  golden: { name: 'Golden Saw', text: 'This level pays double chips and XP.' },
};

/** X-Ray stays up this long. */
export const XRAY_MS = 3000;

export interface LaserCut {
  /** The solution chord in plank coordinates (identifies it across moves). */
  chord: readonly [Point, Point];
  /** Where to draw it on the board now. */
  seg: [Point, Point];
}

const ON_LINE = 0.03;
const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/**
 * The next solution cut that has not been made: the first authored chord whose midpoint is not yet on
 * any piece's edge and lies inside a piece the player still holds. Drawn through that piece's current
 * placement, so it is right even after pieces were moved. Null when no solution cut remains.
 */
export function nextLaserCut(level: LevelDef, pieces: readonly Piece[], chords: readonly (readonly [Point, Point])[][] = solutionCutChords(level)): LaserCut | null {
  for (const group of chords) {
    for (const chord of group) {
      const m = mid(chord[0], chord[1]);
      if (pieces.some((p) => pointOnBoundary(m, p.shape, ON_LINE))) continue;
      const piece = pieces.find((p) => pointStrictlyInside(m, p.shape));
      if (piece) return { chord, seg: [applyTransform(piece.transform, chord[0]), applyTransform(piece.transform, chord[1])] };
    }
  }
  return null;
}

/** Final placed pieces of the authored solution (board coordinates); empty if the solution cannot be run. */
export function xrayPolygons(level: LevelDef): Polygon[] {
  const run = runSolution(level);
  return run.errors.length ? [] : run.pieces.map((p) => worldPolygon(p));
}

/** What the weighting looks at. */
export interface BoostContext {
  cuts: number;
  parCuts: number;
  laser: boolean;
  xray: boolean;
  /** Finishing this level pays full chips/XP (a first clear, or a generated level). */
  paysFull: boolean;
  /** Campaign level: the only place Par Shield is applied (other modes pay out without `settle`). */
  campaign: boolean;
  /** Conveyor level: the laser is a fixed line, the boards are moving. */
  conveyor: boolean;
}

/** Why a booster cannot be used here (shown on the stash button), or null. */
export function boostBlockedReason(id: BoosterId, c: BoostContext): string | null {
  if (id === 'shield' && !c.campaign) return 'Only works in the campaign';
  if (id === 'laser' && c.conveyor) return 'Not on conveyor levels';
  return null;
}

/** How useful each booster is right now (0 = not offered). Keeps the random pick on the job at hand. */
export function boostWeights(c: BoostContext): Record<BoosterId, number> {
  return {
    laser: c.laser && !c.conveyor ? (c.cuts < c.parCuts ? 3 : 2) : 0,
    xray: c.xray ? (c.cuts > 0 ? 3 : 1) : 0,
    // Only worth it near par: from one cut short of par to one over. Two over is already beyond saving.
    shield: !c.campaign ? 0 : c.cuts > c.parCuts + 1 ? 0 : c.cuts >= c.parCuts ? 3 : c.cuts === c.parCuts - 1 ? 2 : 1,
    golden: c.paysFull ? 2 : 0,
  };
}

/** Weighted random pick among the useful boosters; null when none would help. `rng` is one draw in [0,1). */
export function pickBooster(c: BoostContext, rng: number): BoosterId | null {
  const w = boostWeights(c);
  const ids = (Object.keys(w) as BoosterId[]).filter((id) => w[id] > 0);
  let r = rng * ids.reduce((n, id) => n + w[id], 0);
  return ids.find((id) => (r -= w[id]) < 0) ?? ids[0] ?? null;
}
