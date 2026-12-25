import type { MultiPolygon, Point, Polygon } from './types';

/** Signed area via the shoelace formula. Positive for clockwise rings in y-down space. */
export function signedArea(poly: readonly Point[]): number {
  let sum = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % n];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

/** Unsigned polygon area. */
export function area(poly: readonly Point[]): number {
  return Math.abs(signedArea(poly));
}

/** Total area of a set of disjoint polygons. */
export function multiArea(polys: MultiPolygon): number {
  let total = 0;
  for (const p of polys) total += area(p);
  return total;
}

/** Area centroid of a simple polygon. Falls back to the vertex mean for degenerate input. */
export function centroid(poly: Polygon): Point {
  const a = signedArea(poly);
  const n = poly.length;
  if (Math.abs(a) < 1e-12) {
    let sx = 0;
    let sy = 0;
    for (const [x, y] of poly) {
      sx += x;
      sy += y;
    }
    return [sx / n, sy / n];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % n];
    const cross = x1 * y2 - x2 * y1;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  return [cx / (6 * a), cy / (6 * a)];
}
