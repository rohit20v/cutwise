/**
 * Thin, defensive wrapper around `polygon-clipping`.
 * Converts between our open-ring polygons and the library's closed-ring GeoJSON-like format,
 * rounds coordinates to suppress float noise, and supports polygons with holes in results.
 */
import pc from 'polygon-clipping';
import type { MultiPolygon as PCMulti, Polygon as PCPoly, Pair } from 'polygon-clipping';
import { area, signedArea } from './area';
import { cleanPolygon, roundPoint } from './polygon';
import type { MultiPolygon, Point, Polygon } from './types';

/** A polygon with optional holes, as returned by boolean operations. */
export interface Region {
  outer: Polygon;
  holes: Polygon[];
}

const BOOL_PRECISION = 1e-9;

function toRing(poly: readonly Point[]): Pair[] {
  const ring: Pair[] = poly.map((p) => {
    const r = roundPoint(p, BOOL_PRECISION);
    return [r[0], r[1]];
  });
  if (ring.length > 0) ring.push([ring[0][0], ring[0][1]]);
  return ring;
}

export function toPC(poly: readonly Point[]): PCPoly {
  return [toRing(poly)];
}

export function multiToPC(polys: readonly (readonly Point[])[]): PCMulti {
  return polys.filter((p) => p.length >= 3).map((p) => toPC(p));
}

function fromRing(ring: Pair[]): Polygon {
  return cleanPolygon(ring.map((p) => roundPoint([p[0], p[1]], BOOL_PRECISION)));
}

export function fromPC(m: PCMulti): Region[] {
  const out: Region[] = [];
  for (const poly of m) {
    if (poly.length === 0) continue;
    const outer = fromRing(poly[0]);
    if (outer.length === 0) continue;
    const holes = poly
      .slice(1)
      .map(fromRing)
      .filter((h) => h.length > 0);
    out.push({ outer, holes });
  }
  return out;
}

export function regionArea(r: Region): number {
  let a = area(r.outer);
  for (const h of r.holes) a -= area(h);
  return a;
}

export function regionsArea(rs: Region[]): number {
  let a = 0;
  for (const r of rs) a += regionArea(r);
  return a;
}

/** Convert regions back into library input (keeps holes). */
export function regionsToPC(rs: Region[]): PCMulti {
  return rs.map((r) => [toRing(r.outer), ...r.holes.map((h) => toRing(h))]);
}

export class BooleanOpError extends Error {}

function guard<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    throw new BooleanOpError(e instanceof Error ? e.message : String(e));
  }
}

export function intersect(a: PCMulti | PCPoly, b: PCMulti | PCPoly): Region[] {
  return fromPC(guard(() => pc.intersection(a, b)));
}

export function unionAll(polys: readonly (readonly Point[])[]): Region[] {
  const geoms = multiToPC(polys);
  if (geoms.length === 0) return [];
  const [first, ...rest] = geoms;
  return fromPC(guard(() => pc.union(first, ...rest)));
}

export function xor(a: PCMulti | PCPoly, b: PCMulti | PCPoly): Region[] {
  return fromPC(guard(() => pc.xor(a, b)));
}

export function difference(a: PCMulti | PCPoly, b: PCMulti | PCPoly): Region[] {
  return fromPC(guard(() => pc.difference(a, b)));
}

/** Area of a MultiPolygon (no holes) — convenience for simple inputs. */
export function polysArea(polys: MultiPolygon): number {
  return polys.reduce((s, p) => s + Math.abs(signedArea(p)), 0);
}
