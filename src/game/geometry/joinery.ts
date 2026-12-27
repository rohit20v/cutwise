/**
 * Chisel notches and glue joints. Pure polygon operations, area-conserving.
 */
import { area } from './area';
import { BooleanOpError, difference, intersect, toPC, unionAll, type Region } from './boolean';
import { dist, distToSegment, normalizeOrientation, pointInPolygon } from './polygon';
import { DEFAULT_MIN_PIECE_AREA } from './splitting';
import type { Point, Polygon } from './types';

export type NotchFailure = 'no-edge' | 'edge-too-short' | 'sliver' | 'invalid-geometry' | 'area-mismatch';

export type NotchResult =
  | { ok: true; remainder: Polygon[]; offcuts: Polygon[]; notch: Polygon }
  | { ok: false; reason: NotchFailure };

export interface NotchOptions {
  /** Notch mouth width and depth (units). */
  size?: number;
  /** The notch start snaps to multiples of this along the edge (units). */
  grid?: number;
  /** How far from an edge the tap may land (units). */
  radius?: number;
  minArea?: number;
  /**
   * Dovetail: the notch widens by this much on each side at its bottom (a trapezoid, wider at depth).
   * The mouth then stays at least one grid step (and the flare) clear of the edge's ends. 0 = square.
   */
  flare?: number;
}

/**
 * The edge-aligned notch for a tap at `p`: on the nearest edge (within `radius`), its start snapped
 * to the grid along the edge and kept within the edge, reaching inwards. Square, or a dovetail
 * trapezoid when `flare` > 0. Corners in order: mouth start, mouth end, bottom end, bottom start.
 */
export function notchShape(poly: Polygon, p: Point, opts: NotchOptions = {}): Polygon | NotchFailure {
  const size = opts.size ?? 0.5;
  const grid = opts.grid ?? 0.5;
  const flare = opts.flare ?? 0;
  let best = -1;
  let bestD = opts.radius ?? 0.25;
  for (let i = 0; i < poly.length; i++) {
    const d = distToSegment(p, poly[i], poly[(i + 1) % poly.length]);
    if (d <= bestD) {
      bestD = d;
      best = i;
    }
  }
  if (best < 0) return 'no-edge';
  const a = poly[best];
  const b = poly[(best + 1) % poly.length];
  const len = dist(a, b);
  // Mouth start range along the edge: anywhere for a square; grid-aligned and clear of the ends for a dovetail.
  const lo = flare > 0 ? Math.ceil(flare / grid - 1e-9) * grid : 0;
  const hi = flare > 0 ? Math.floor((len - size - flare) / grid + 1e-9) * grid : len - size;
  if (hi < lo - 1e-9) return 'edge-too-short';
  const ux = (b[0] - a[0]) / len;
  const uy = (b[1] - a[1]) / len;
  const along = (p[0] - a[0]) * ux + (p[1] - a[1]) * uy;
  const s = Math.min(hi, Math.max(lo, Math.round((along - size / 2) / grid) * grid));
  // Inward normal: the side of the edge's midpoint that lies inside the polygon.
  const mid: Point = [a[0] + ux * len * 0.5, a[1] + uy * len * 0.5];
  const inside = pointInPolygon([mid[0] - uy * 1e-4, mid[1] + ux * 1e-4], poly);
  const nx = inside ? -uy : uy;
  const ny = inside ? ux : -ux;
  const e0: Point = [a[0] + ux * s, a[1] + uy * s];
  const e1: Point = [e0[0] + ux * size, e0[1] + uy * size];
  return [
    e0,
    e1,
    [e1[0] + nx * size + ux * flare, e1[1] + ny * size + uy * flare],
    [e0[0] + nx * size - ux * flare, e0[1] + ny * size - uy * flare],
  ];
}

const outers = (rs: Region[]): Polygon[] => rs.map((r) => normalizeOrientation(r.outer)).filter((q) => q.length >= 3);

/** Chisels a notch (square or dovetail) out of `poly` at the edge nearest `p`. The removed wood is returned as offcuts. */
export function chiselNotch(poly: Polygon, p: Point, opts: NotchOptions = {}): NotchResult {
  const notch = notchShape(poly, p, opts);
  if (typeof notch === 'string') return { ok: false, reason: notch };
  let remainder: Polygon[];
  let offcuts: Polygon[];
  try {
    const rest = difference(toPC(poly), toPC(notch));
    // The notch sits on the boundary, so the remainder cannot have holes; guard anyway.
    if (rest.some((r) => r.holes.length)) return { ok: false, reason: 'invalid-geometry' };
    remainder = outers(rest);
    offcuts = outers(intersect(toPC(poly), toPC(notch)));
  } catch (e) {
    if (e instanceof BooleanOpError) return { ok: false, reason: 'invalid-geometry' };
    throw e;
  }
  if (!remainder.length || !offcuts.length) return { ok: false, reason: 'invalid-geometry' };
  const minArea = opts.minArea ?? DEFAULT_MIN_PIECE_AREA;
  if ([...remainder, ...offcuts].some((q) => area(q) < minArea)) return { ok: false, reason: 'sliver' };
  const total = [...remainder, ...offcuts].reduce((s, q) => s + area(q), 0);
  if (Math.abs(total - area(poly)) > 1e-6 * Math.max(1, area(poly))) return { ok: false, reason: 'area-mismatch' };
  return { ok: true, remainder, offcuts, notch };
}

/** Total length along which the boundaries of `a` and `b` coincide (edges collinear and overlapping). */
export function sharedBoundaryLength(a: Polygon, b: Polygon, eps = 1e-6): number {
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    const p = a[i];
    const q = a[(i + 1) % a.length];
    const len = dist(p, q);
    if (len < eps) continue;
    const ux = (q[0] - p[0]) / len;
    const uy = (q[1] - p[1]) / len;
    const off = (r: Point) => (r[0] - p[0]) * uy - (r[1] - p[1]) * ux;
    const at = (r: Point) => (r[0] - p[0]) * ux + (r[1] - p[1]) * uy;
    for (let j = 0; j < b.length; j++) {
      const c = b[j];
      const d = b[(j + 1) % b.length];
      if (Math.abs(off(c)) > eps || Math.abs(off(d)) > eps) continue;
      const lo = Math.max(0, Math.min(at(c), at(d)));
      const hi = Math.min(len, Math.max(at(c), at(d)));
      if (hi > lo) total += hi - lo;
    }
  }
  return total;
}

export type MergeFailure = 'overlapping' | 'hole' | 'not-touching' | 'invalid-geometry';

/** Union of two touching, non-overlapping polygons into one simple polygon (no holes). */
export function mergePolygons(a: Polygon, b: Polygon): { ok: true; shape: Polygon } | { ok: false; reason: MergeFailure } {
  let rs: Region[];
  try {
    rs = unionAll([a, b]);
  } catch (e) {
    if (e instanceof BooleanOpError) return { ok: false, reason: 'invalid-geometry' };
    throw e;
  }
  const sum = area(a) + area(b);
  const merged = rs.reduce((s, r) => s + area(r.outer) - r.holes.reduce((h, q) => h + area(q), 0), 0);
  if (sum - merged > 1e-6 * Math.max(1, sum)) return { ok: false, reason: 'overlapping' };
  if (rs.length !== 1) return { ok: false, reason: 'not-touching' };
  if (rs[0].holes.length) return { ok: false, reason: 'hole' };
  return { ok: true, shape: normalizeOrientation(rs[0].outer) };
}
