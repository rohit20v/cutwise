/**
 * Round-log geometry helpers. A log cross-section is a regular polygon with
 * LOG_SIDES vertices at angles k·(360/LOG_SIDES)°, starting at 0° (pointing +x).
 *
 * LOG_SIDES = 24 → vertices every 15°, which matches the in-game 15° rotation snap,
 * so any wedge rotated by a multiple of 15° lands exactly on other vertices and the
 * vertex-to-vertex placement snap works.
 */
import { roundPoint } from '../geometry/polygon';
import type { Point, Polygon } from '../geometry/types';

export const LOG_SIDES = 24;

/** Vertex k (any integer, wraps) of a log centred at (cx, cy) with radius r. */
export function logVertex(cx: number, cy: number, r: number, k: number): Point {
  const a = ((((k % LOG_SIDES) + LOG_SIDES) % LOG_SIDES) * 2 * Math.PI) / LOG_SIDES;
  return roundPoint([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
}

/** Full log cross-section. */
export function logPolygon(cx: number, cy: number, r: number): Polygon {
  return Array.from({ length: LOG_SIDES }, (_, k) => logVertex(cx, cy, r, k));
}

/**
 * Arc vertices from index `from` to `to` inclusive, going in increasing index
 * (clockwise on screen since y is down). E.g. 0..12 is the lower half rim.
 */
export function logArc(cx: number, cy: number, r: number, from: number, to: number): Point[] {
  const out: Point[] = [];
  const end = to >= from ? to : to + LOG_SIDES;
  for (let k = from; k <= end; k++) out.push(logVertex(cx, cy, r, k));
  return out;
}

/** Wedge (pie slice): centre + arc from..to. Half log = logWedge(.., 0, 12). */
export function logWedge(cx: number, cy: number, r: number, from: number, to: number): Polygon {
  return [[cx, cy], ...logArc(cx, cy, r, from, to)];
}

/** Segment (chord cut): arc from..to closed by the straight chord. */
export function logSegment(cx: number, cy: number, r: number, from: number, to: number): Polygon {
  return logArc(cx, cy, r, from, to);
}
