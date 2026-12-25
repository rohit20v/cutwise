/**
 * Straight-line polygon splitting.
 *
 * Strategy: intersect the polygon with the two half-planes on either side of the cut line
 * using robust polygon clipping. This works for concave polygons (one line may yield three
 * or more pieces) and avoids fragile hand-written edge walking.
 *
 * Kerf (material removed by the blade) is supported by shrinking each half-plane by kerf/2.
 * The game uses kerf = 0 so puzzle geometry stays exact and no material silently disappears.
 */
import { area } from './area';
import { BooleanOpError, intersect, toPC } from './boolean';
import { linePolygonChords, type Chord } from './intersections';
import { bounds, dist, normalizeOrientation, pointOnSegment } from './polygon';
import { EPS, type Point, type Polygon } from './types';

export interface SplitOptions {
  /** Pieces smaller than this area (units²) make the cut invalid. */
  minArea?: number;
  /** Width of material removed by the saw. Default 0. */
  kerf?: number;
  /** Relative tolerance for the area-conservation check. */
  areaTolerance?: number;
}

export type SplitFailure =
  | 'degenerate-line'
  | 'no-intersection'
  | 'along-edge'
  | 'sliver'
  | 'area-mismatch'
  | 'invalid-geometry';

export type SplitResult =
  | { ok: true; pieces: Polygon[]; chords: Chord[] }
  | { ok: false; reason: SplitFailure };

export const DEFAULT_MIN_PIECE_AREA = 0.04;

const NEAR_LINE = 1e-6;

function snapVerticesToLine(poly: Polygon, a: Point, b: Point): Polygon {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return poly;
  const ux = dx / len;
  const uy = dy / len;
  let changed = false;
  const out = poly.map((p): Point => {
    const d = (p[0] - a[0]) * uy - (p[1] - a[1]) * ux;
    if (d === 0 || Math.abs(d) >= NEAR_LINE) return p;
    changed = true;
    return [p[0] - d * uy, p[1] + d * ux];
  });
  return changed ? out : poly;
}

/** Large quad covering the half-plane to the left (positive normal side) of the line. */
function halfPlaneQuad(anchor: Point, ux: number, uy: number, big: number, side: 1 | -1, offset: number): Polygon {
  const nx = -uy * side;
  const ny = ux * side;
  const ox = anchor[0] + nx * offset;
  const oy = anchor[1] + ny * offset;
  return [
    [ox - ux * big, oy - uy * big],
    [ox + ux * big, oy + uy * big],
    [ox + ux * big + nx * big, oy + uy * big + ny * big],
    [ox - ux * big + nx * big, oy - uy * big + ny * big],
  ];
}

function lineRunsAlongEdge(poly: Polygon, a: Point, b: Point): boolean {
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    if (dist(p, q) < EPS) continue;
    // Both edge endpoints on the infinite line => collinear edge.
    const far: Point = [a[0] + (b[0] - a[0]) * 1e3, a[1] + (b[1] - a[1]) * 1e3];
    const nearFar: Point = [a[0] - (b[0] - a[0]) * 1e3, a[1] - (b[1] - a[1]) * 1e3];
    if (pointOnSegment(p, nearFar, far, 1e-7) && pointOnSegment(q, nearFar, far, 1e-7)) return true;
  }
  return false;
}

/**
 * Splits `poly` with the infinite straight line through a and b.
 * Returns all resulting pieces (two or more) or a failure reason.
 */
export function splitPolygonByLine(poly: Polygon, a: Point, b: Point, opts: SplitOptions = {}): SplitResult {
  const minArea = opts.minArea ?? DEFAULT_MIN_PIECE_AREA;
  const kerf = Math.max(0, opts.kerf ?? 0);
  const areaTol = opts.areaTolerance ?? 1e-6;

  const len = dist(a, b);
  if (!Number.isFinite(len) || len < 1e-6) return { ok: false, reason: 'degenerate-line' };
  if (poly.length < 3 || area(poly) < EPS) return { ok: false, reason: 'invalid-geometry' };

  // Robustness: vertices within NEAR_LINE of the cut line are projected onto it, so a cut
  // aimed at a corner (e.g. through irrational log vertices after rounding) never leaves a
  // microscopic sliver. Moves vertices by < 1e-6 units; area change is negligible.
  poly = snapVerticesToLine(poly, a, b);
  const chords = linePolygonChords(poly, a, b);
  if (chords.length === 0) {
    return { ok: false, reason: lineRunsAlongEdge(poly, a, b) ? 'along-edge' : 'no-intersection' };
  }

  const ux = (b[0] - a[0]) / len;
  const uy = (b[1] - a[1]) / len;
  const bb = bounds(poly);
  const cx = (bb.minX + bb.maxX) / 2;
  const cy = (bb.minY + bb.maxY) / 2;
  // Anchor = projection of the bbox centre onto the line (keeps numbers small).
  const s = (cx - a[0]) * ux + (cy - a[1]) * uy;
  const anchor: Point = [a[0] + ux * s, a[1] + uy * s];
  const big = Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY) * 4 + 10;

  let pieces: Polygon[];
  try {
    const subject = toPC(poly);
    const left = intersect(subject, toPC(halfPlaneQuad(anchor, ux, uy, big, 1, kerf / 2)));
    const right = intersect(subject, toPC(halfPlaneQuad(anchor, ux, uy, big, -1, kerf / 2)));
    // A half-plane clip of a simple polygon cannot create holes; keep outer rings.
    pieces = [...left, ...right].map((r) => normalizeOrientation(r.outer)).filter((p) => p.length >= 3);
  } catch (e) {
    if (e instanceof BooleanOpError) return { ok: false, reason: 'invalid-geometry' };
    throw e;
  }

  if (pieces.length < 2) return { ok: false, reason: 'no-intersection' };
  if (pieces.some((p) => area(p) < minArea)) return { ok: false, reason: 'sliver' };

  if (kerf === 0) {
    const total = pieces.reduce((acc, p) => acc + area(p), 0);
    const original = area(poly);
    if (Math.abs(total - original) > areaTol * Math.max(1, original)) {
      return { ok: false, reason: 'area-mismatch' };
    }
  }
  return { ok: true, pieces, chords };
}
