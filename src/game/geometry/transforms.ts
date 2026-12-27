/**
 * Rigid 2D transforms (optional mirror, rotation, translation). No scaling: wood pieces can
 * be moved, turned and (on two-sided levels) flipped over, but never stretched.
 *
 *   world = R(rot) · M · source + (tx, ty)      M = mirror x (x → −x) when `flip`, else I
 *
 * Rotation is stored in degrees so multiples of 90° stay exact.
 */
import { roundPoint } from './polygon';
import type { Point, Polygon } from './types';

export interface Transform {
  /** Rotation in degrees, clockwise on screen (y-down). Normalised to [0, 360). */
  rot: number;
  tx: number;
  ty: number;
  /** Mirrored (back face up). Absent = false. */
  flip?: boolean;
}

export const IDENTITY: Transform = Object.freeze({ rot: 0, tx: 0, ty: 0 });

export function normalizeDeg(deg: number): number {
  let d = deg % 360;
  if (d < 0) d += 360;
  // Snap float noise (e.g. 89.99999999999) to the nearest 1e-9 degree.
  const r = Math.round(d * 1e9) / 1e9;
  return r >= 360 ? 0 : r;
}

/** cos/sin of an angle in degrees, exact for multiples of 90°. */
export function cosSinDeg(deg: number): [number, number] {
  const d = normalizeDeg(deg);
  if (d === 0) return [1, 0];
  if (d === 90) return [0, 1];
  if (d === 180) return [-1, 0];
  if (d === 270) return [0, -1];
  const r = (d * Math.PI) / 180;
  return [Math.cos(r), Math.sin(r)];
}

export function applyTransform(t: Transform, p: Point): Point {
  const [c, s] = cosSinDeg(t.rot);
  const x = t.flip ? -p[0] : p[0];
  return [x * c - p[1] * s + t.tx, x * s + p[1] * c + t.ty];
}

export function invertPoint(t: Transform, p: Point): Point {
  const [c, s] = cosSinDeg(t.rot);
  const x = p[0] - t.tx;
  const y = p[1] - t.ty;
  const lx = x * c + y * s;
  return [t.flip ? -lx : lx, -x * s + y * c];
}

/** Maps points of `inner`'s source frame into `outer`'s source frame: outer⁻¹ ∘ inner. */
export function relativePoint(outer: Transform, inner: Transform, p: Point): Point {
  return invertPoint(outer, applyTransform(inner, p));
}

export function transformPolygon(t: Transform, poly: Polygon): Polygon {
  return poly.map((p) => roundPoint(applyTransform(t, p)));
}

export function translateTransform(t: Transform, dx: number, dy: number): Transform {
  return { ...t, tx: t.tx + dx, ty: t.ty + dy };
}

/** Compose: first apply t, then rotate by `deg` about world point `pivot`. */
export function rotateAbout(t: Transform, deg: number, pivot: Point): Transform {
  const [c, s] = cosSinDeg(deg);
  const x = t.tx - pivot[0];
  const y = t.ty - pivot[1];
  return {
    ...t,
    rot: normalizeDeg(t.rot + deg),
    tx: x * c - y * s + pivot[0],
    ty: x * s + y * c + pivot[1],
  };
}

/** Compose: first apply t, then mirror the world left↔right about the vertical line x = `axisX`. */
export function mirrorAbout(t: Transform, axisX: number): Transform {
  // Mx · R(θ) = R(−θ) · Mx, so mirroring the world negates the rotation and toggles the flip.
  const out: Transform = { rot: normalizeDeg(-t.rot), tx: 2 * axisX - t.tx, ty: t.ty };
  if (!t.flip) out.flip = true;
  return out;
}

export function sameTransform(a: Transform, b: Transform): boolean {
  return a.rot === b.rot && a.tx === b.tx && a.ty === b.ty && !a.flip === !b.flip;
}

/** Smallest signed difference a - b in degrees, in (-180, 180]. */
export function angleDiff(a: number, b: number): number {
  let d = normalizeDeg(a) - normalizeDeg(b);
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

/** Transform that rotates by `rot` (optionally mirrored first) and puts `anchor` (plank frame) on world point `to`. */
export function placeByAnchor(rot: number, anchor: Point, to: Point, flip = false): Transform {
  const r = normalizeDeg(rot);
  const [c, s] = cosSinDeg(r);
  const x = flip ? -anchor[0] : anchor[0];
  const t: Transform = { rot: r, tx: to[0] - (x * c - anchor[1] * s), ty: to[1] - (x * s + anchor[1] * c) };
  if (flip) t.flip = true;
  return t;
}
