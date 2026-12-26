/**
 * Freeform (jigsaw) cuts: path simplification and splitting a polygon along a polyline.
 *
 * Splitting strategy mirrors the straight saw: the polyline is extended straight beyond both
 * ends to a large box around the polygon; the box is then divided into the two regions on
 * either side of the extended polyline, and the polygon is intersected with each region using
 * robust polygon clipping. Area is conserved by construction (checked).
 */
import { area } from './area';
import { BooleanOpError, intersect, toPC } from './boolean';
import { segmentIntersection } from './intersections';
import { bounds, dist, normalizeOrientation, pointOnSegment } from './polygon';
import { DEFAULT_MIN_PIECE_AREA, type SplitFailure } from './splitting';
import type { Point, Polygon } from './types';

export type PolylineSplitFailure = SplitFailure | 'self-intersecting';

export type PolylineSplitResult = { ok: true; pieces: Polygon[] } | { ok: false; reason: PolylineSplitFailure };

/** Ramer–Douglas–Peucker with distance tolerance `eps`. Keeps the first and last point. */
function rdp(pts: readonly Point[], eps: number): Point[] {
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    const [ax, ay] = pts[i];
    const dx = pts[j][0] - ax;
    const dy = pts[j][1] - ay;
    const len = Math.hypot(dx, dy);
    let best = -1;
    let bestD = eps;
    for (let k = i + 1; k < j; k++) {
      const d = len < 1e-12 ? dist(pts[k], pts[i]) : Math.abs((pts[k][0] - ax) * dy - (pts[k][1] - ay) * dx) / len;
      if (d > bestD) {
        bestD = d;
        best = k;
      }
    }
    if (best < 0) continue;
    keep[best] = 1;
    stack.push([i, best], [best, j]);
  }
  return pts.filter((_, k) => keep[k] === 1);
}

/**
 * Simplifies a hand-drawn path to at most `maxPoints` points (RDP, growing the tolerance from
 * `tolerance` units until it fits). Consecutive duplicates are dropped.
 */
export function simplifyPath(path: readonly Point[], maxPoints = 24, tolerance = 0.05): Point[] {
  const pts = path.filter((p, i) => i === 0 || dist(p, path[i - 1]) > 1e-9);
  if (pts.length <= 2) return pts;
  let eps = tolerance;
  let out = rdp(pts, eps);
  while (out.length > maxPoints) {
    eps = Math.max(eps * 1.5, 1e-3);
    out = rdp(pts, eps);
  }
  return out;
}

/** True when the open polyline touches itself anywhere other than at shared joints. */
export function polylineSelfIntersects(line: readonly Point[]): boolean {
  const n = line.length - 1; // segments
  for (let i = 0; i < n; i++) {
    const a = line[i];
    const b = line[i + 1];
    // Adjacent segment folding straight back over this one.
    if (i + 2 <= n && (pointOnSegment(line[i + 2], a, b, 1e-9) || pointOnSegment(a, b, line[i + 2], 1e-9))) return true;
    for (let j = i + 2; j < n; j++) {
      const c = line[j];
      const d = line[j + 1];
      if (
        segmentIntersection(a, b, c, d) ||
        pointOnSegment(c, a, b, 1e-9) ||
        pointOnSegment(d, a, b, 1e-9) ||
        pointOnSegment(a, c, d, 1e-9) ||
        pointOnSegment(b, c, d, 1e-9)
      )
        return true;
    }
  }
  return false;
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Where the ray from p (inside the box) along unit direction (ux, uy) leaves the box. */
function rayExit(p: Point, ux: number, uy: number, b: Box): Point {
  let t = Infinity;
  if (ux > 1e-12) t = Math.min(t, (b.x1 - p[0]) / ux);
  if (ux < -1e-12) t = Math.min(t, (b.x0 - p[0]) / ux);
  if (uy > 1e-12) t = Math.min(t, (b.y1 - p[1]) / uy);
  if (uy < -1e-12) t = Math.min(t, (b.y0 - p[1]) / uy);
  return [p[0] + ux * t, p[1] + uy * t];
}

/** Clockwise (on screen) perimeter parameter of a point on the box boundary, starting top-left. */
function perimeterParam(q: Point, b: Box): number {
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  const e = 1e-9 * (w + h);
  if (Math.abs(q[1] - b.y0) <= e) return q[0] - b.x0;
  if (Math.abs(q[0] - b.x1) <= e) return w + (q[1] - b.y0);
  if (Math.abs(q[1] - b.y1) <= e) return w + h + (b.x1 - q[0]);
  return 2 * w + h + (b.y1 - q[1]);
}

/** Box corners met when walking the boundary from `from` to `to` (clockwise when dir = 1). */
function cornersBetween(from: Point, to: Point, b: Box, dir: 1 | -1): Point[] {
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  const per = 2 * (w + h);
  const corners: [Point, number][] = [
    [[b.x0, b.y0], 0],
    [[b.x1, b.y0], w],
    [[b.x1, b.y1], w + h],
    [[b.x0, b.y1], 2 * w + h],
  ];
  const s0 = perimeterParam(from, b);
  const span = (((perimeterParam(to, b) - s0) * dir) % per + per) % per;
  return corners
    .map(([p, s]) => [p, ((((s - s0) * dir) % per) + per) % per] as const)
    .filter(([, d]) => d > 0 && d < span)
    .sort((x, y) => x[1] - y[1])
    .map(([p]) => p);
}

/**
 * Splits `poly` along the polyline `path`, extended straight beyond both ends. Returns two or
 * more pieces, or a failure. The caller decides whether the path actually crosses the piece.
 */
export function splitPolygonByPolyline(
  poly: Polygon,
  path: readonly Point[],
  opts: { minArea?: number; areaTolerance?: number } = {},
): PolylineSplitResult {
  const minArea = opts.minArea ?? DEFAULT_MIN_PIECE_AREA;
  const areaTol = opts.areaTolerance ?? 1e-6;
  const pts = path.filter((p, i) => i === 0 || dist(p, path[i - 1]) > 1e-9);
  if (pts.length < 2 || dist(pts[0], pts[pts.length - 1]) < 1e-6) return { ok: false, reason: 'degenerate-line' };
  if (poly.length < 3 || area(poly) < 1e-9) return { ok: false, reason: 'invalid-geometry' };

  const bb = bounds([...poly, ...pts]);
  const m = Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY) + 10;
  const box: Box = { x0: bb.minX - m, y0: bb.minY - m, x1: bb.maxX + m, y1: bb.maxY + m };
  const n = pts.length;
  const unit = (from: Point, to: Point): [number, number] => {
    const l = dist(from, to);
    return [(to[0] - from[0]) / l, (to[1] - from[1]) / l];
  };
  const [sx, sy] = unit(pts[1], pts[0]);
  const [ex, ey] = unit(pts[n - 2], pts[n - 1]);
  const q0 = rayExit(pts[0], sx, sy, box);
  const qn = rayExit(pts[n - 1], ex, ey, box);
  const line = [q0, ...pts, qn];
  if (polylineSelfIntersects(line)) return { ok: false, reason: 'self-intersecting' };

  let pieces: Polygon[];
  try {
    const subject = toPC(poly);
    pieces = ([1, -1] as const)
      .flatMap((dir) => intersect(subject, toPC([...line, ...cornersBetween(qn, q0, box, dir)])))
      // Intersecting two simple polygons cannot create holes; keep outer rings.
      .map((r) => normalizeOrientation(r.outer))
      .filter((p) => p.length >= 3);
  } catch (e) {
    if (e instanceof BooleanOpError) return { ok: false, reason: 'invalid-geometry' };
    throw e;
  }
  if (pieces.length < 2) return { ok: false, reason: 'no-intersection' };
  if (pieces.some((p) => area(p) < minArea)) return { ok: false, reason: 'sliver' };
  const total = pieces.reduce((s, p) => s + area(p), 0);
  const original = area(poly);
  if (Math.abs(total - original) > areaTol * Math.max(1, original)) return { ok: false, reason: 'area-mismatch' };
  return { ok: true, pieces };
}
