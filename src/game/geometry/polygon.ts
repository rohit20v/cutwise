import { area, signedArea } from './area';
import { COORD_PRECISION, EPS, type Point, type Polygon } from './types';

export { area, signedArea, centroid, multiArea } from './area';

export function roundCoord(v: number, precision = COORD_PRECISION): number {
  const r = Math.round(v / precision) * precision;
  // Normalise -0 and trim representation noise (e.g. 2.0000000000000004).
  return r === 0 ? 0 : Number(r.toFixed(9));
}

export function roundPoint(p: Point, precision = COORD_PRECISION): Point {
  return [roundCoord(p[0], precision), roundCoord(p[1], precision)];
}

export function dist(a: Point, b: Point): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

export function samePoint(a: Point, b: Point, eps = EPS): boolean {
  return Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps;
}

/** 2D cross product of (b - a) x (c - a). */
export function cross(a: Point, b: Point, c: Point): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function bounds(poly: readonly Point[]): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

/** True when p lies on segment ab (within eps distance). */
export function pointOnSegment(p: Point, a: Point, b: Point, eps = 1e-7): boolean {
  const len = dist(a, b);
  if (len < EPS) return dist(p, a) <= eps;
  const d = Math.abs(cross(a, b, p)) / len;
  if (d > eps) return false;
  const dot = (p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]);
  return dot >= -eps * len && dot <= len * len + eps * len;
}

export function pointOnBoundary(p: Point, poly: Polygon, eps = 1e-7): boolean {
  for (let i = 0; i < poly.length; i++) {
    if (pointOnSegment(p, poly[i], poly[(i + 1) % poly.length], eps)) return true;
  }
  return false;
}

/** Even-odd point-in-polygon test. Boundary points are not reliably classified; use pointOnBoundary first. */
export function pointInPolygon(p: Point, poly: Polygon): boolean {
  const [px, py] = p;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Strict interior test: inside and not on the boundary. */
export function pointStrictlyInside(p: Point, poly: Polygon, eps = 1e-7): boolean {
  return !pointOnBoundary(p, poly, eps) && pointInPolygon(p, poly);
}

/**
 * Removes closing duplicates, consecutive duplicates and collinear vertices.
 * Returns an empty array if the result is degenerate (< 3 vertices or ~zero area).
 */
export function cleanPolygon(poly: readonly Point[], eps = 1e-9): Polygon {
  let pts: Point[] = [];
  for (const p of poly) {
    if (pts.length === 0 || !samePoint(pts[pts.length - 1], p, eps)) pts.push(p);
  }
  while (pts.length > 1 && samePoint(pts[0], pts[pts.length - 1], eps)) pts.pop();

  // Iteratively drop collinear vertices.
  let changed = true;
  while (changed && pts.length >= 3) {
    changed = false;
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i - 1 + pts.length) % pts.length];
      const cur = pts[i];
      const next = pts[(i + 1) % pts.length];
      const len = dist(prev, next);
      if (len < eps || Math.abs(cross(prev, cur, next)) / Math.max(len, eps) < eps * 10) {
        pts = pts.filter((_, k) => k !== i);
        changed = true;
        break;
      }
    }
  }
  if (pts.length < 3 || area(pts) < eps) return [];
  return pts;
}

/** Returns the polygon with a consistent orientation (positive signed area in y-down space). */
export function normalizeOrientation(poly: Polygon): Polygon {
  return signedArea(poly) < 0 ? [...poly].reverse() : poly;
}

export function translatePolygon(poly: Polygon, dx: number, dy: number): Polygon {
  return poly.map(([x, y]) => [x + dx, y + dy] as const);
}

/** Axis-aligned rectangle helper for level authoring. */
export function rect(x: number, y: number, w: number, h: number): Polygon {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

/** Regular polygon approximation (e.g. future round logs). */
export function regularPolygon(cx: number, cy: number, r: number, sides: number, startAngle = 0): Polygon {
  const out: Point[] = [];
  for (let i = 0; i < sides; i++) {
    const a = startAngle + (i / sides) * Math.PI * 2;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

/** Shortest distance from point p to segment ab. */
export function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 < EPS) return dist(p, a);
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}
