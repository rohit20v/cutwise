/**
 * Level authoring: put a piece where the intended solution moves it. Pure (geometry only) so level
 * files, which form their own lazy chunk, can use it without pulling in the engine.
 *
 * Targets are built from the pieces the intended solution produces: `place` puts a piece shape (in the
 * frame of the board it was cut from) exactly the way the game's `move` does (same transform code) and
 * returns both the placed polygon (for the target) and the matching solution step, so they can't drift apart.
 */
import { placeByAnchor, transformPolygon } from '../geometry/transforms';
import type { Point, Polygon } from '../geometry/types';
import type { SolutionStep } from './levelTypes';

export interface Placed {
  /** The shape where the move puts it (world). */
  poly: Polygon;
  /** The matching solution `move` step. */
  step: SolutionStep;
}

/** Mean of a polygon's vertices: inside any convex shape, a handy `pick` point for it. */
export function vertexMean(poly: Polygon): Point {
  return [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
}

/**
 * Places `shape` so that its point `anchor` lands on world point `to`, turned to `rot` degrees (and
 * mirrored first when `flip`). `pick` is the plank-frame point the move step uses to find the piece;
 * `'vertex-mean'` uses the mean of the shape's vertices (convex shapes only).
 */
export function place(
  shape: Polygon,
  pick: Point | 'vertex-mean',
  anchor: Point,
  to: Point,
  opts: { rot?: number; flip?: boolean } = {},
): Placed {
  const { rot = 0, flip = false } = opts;
  const poly = transformPolygon(placeByAnchor(rot, anchor, to, flip), shape);
  const at = pick === 'vertex-mean' ? vertexMean(shape) : pick;
  const step: SolutionStep = { type: 'move', pick: at, anchor, to, ...(rot ? { rotate: rot } : {}), ...(flip ? { flip: true } : {}) };
  return { poly, step };
}
