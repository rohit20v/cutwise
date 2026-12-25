import { dist, pointStrictlyInside } from './polygon';
import { EPS, type Point, type Polygon } from './types';

export interface SegmentHit {
  point: Point;
  /** Parameter along the first segment (0..1). */
  t: number;
  /** Parameter along the second segment (0..1). */
  u: number;
}

/**
 * Intersection of segments ab and cd. Returns null when they don't intersect or are
 * parallel/collinear (collinear overlap is not a single point).
 */
export function segmentIntersection(a: Point, b: Point, c: Point, d: Point, eps = EPS): SegmentHit | null {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const denom = rx * sy - ry * sx;
  const scale = Math.hypot(rx, ry) * Math.hypot(sx, sy);
  if (scale < eps || Math.abs(denom) / scale < 1e-12) return null;
  const qpx = c[0] - a[0];
  const qpy = c[1] - a[1];
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;
  const tol = 1e-12;
  if (t < -tol || t > 1 + tol || u < -tol || u > 1 + tol) return null;
  return { point: [a[0] + t * rx, a[1] + t * ry], t, u };
}

/**
 * Intersection of the infinite lines through ab and cd, or null if (nearly) parallel.
 */
export function lineIntersection(a: Point, b: Point, c: Point, d: Point): Point | null {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const denom = rx * sy - ry * sx;
  const scale = Math.hypot(rx, ry) * Math.hypot(sx, sy);
  if (scale < EPS || Math.abs(denom) / scale < 1e-12) return null;
  const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / denom;
  return [a[0] + t * rx, a[1] + t * ry];
}

/** A maximal interval of the line that lies in the polygon interior. */
export interface Chord {
  /** Parameters along the line a + t (b - a). t0 < t1. */
  t0: number;
  t1: number;
  p0: Point;
  p1: Point;
  length: number;
}

/**
 * Computes the interior chords of the infinite line through a and b with the polygon.
 * Works for concave polygons; segments that run along polygon edges are not interior
 * and are therefore excluded. Chords are sorted by t.
 */
export function linePolygonChords(poly: Polygon, a: Point, b: Point, eps = 1e-9): Chord[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < EPS || poly.length < 3) return [];
  const ux = dx / len;
  const uy = dy / len;

  // Signed distance of each vertex to the line; snap tiny values to zero.
  const sd = poly.map(([x, y]) => {
    const v = (x - a[0]) * uy - (y - a[1]) * ux;
    return Math.abs(v) < eps ? 0 : v;
  });
  const tOf = (p: Point) => ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (len * len);

  const ts: number[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const di = sd[i];
    const dj = sd[j];
    if (di === 0) ts.push(tOf(poly[i]));
    if ((di < 0 && dj > 0) || (di > 0 && dj < 0)) {
      const s = di / (di - dj);
      const p: Point = [poly[i][0] + s * (poly[j][0] - poly[i][0]), poly[i][1] + s * (poly[j][1] - poly[i][1])];
      ts.push(tOf(p));
    }
  }
  if (ts.length < 2) return [];
  ts.sort((x, y) => x - y);
  const uniq: number[] = [];
  const tEps = eps / len;
  for (const t of ts) if (uniq.length === 0 || t - uniq[uniq.length - 1] > tEps) uniq.push(t);

  const at = (t: number): Point => [a[0] + t * dx, a[1] + t * dy];
  const chords: Chord[] = [];
  for (let i = 0; i + 1 < uniq.length; i++) {
    const t0 = uniq[i];
    const t1 = uniq[i + 1];
    const mid = at((t0 + t1) / 2);
    if (!pointStrictlyInside(mid, poly, 1e-9)) continue;
    const prev = chords[chords.length - 1];
    if (prev && Math.abs(prev.t1 - t0) <= tEps) {
      // Line passes through a vertex while staying inside: merge.
      prev.t1 = t1;
      prev.p1 = at(t1);
      prev.length = dist(prev.p0, prev.p1);
    } else {
      const p0 = at(t0);
      const p1 = at(t1);
      chords.push({ t0, t1, p0, p1, length: dist(p0, p1) });
    }
  }
  return chords;
}
