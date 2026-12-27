import { describe, expect, it } from 'vitest';
import { chiselNotch, mergePolygons, notchShape, sharedBoundaryLength } from '../../src/game/geometry/joinery';
import { area, bounds, rect } from '../../src/game/geometry/polygon';
import { polylineSelfIntersects, simplifyPath, splitPolygonByPolyline } from '../../src/game/geometry/polyline';
import {
  applyTransform,
  invertPoint,
  mirrorAbout,
  rotateAbout,
  sameTransform,
  transformPolygon,
  translateTransform,
  type Transform,
} from '../../src/game/geometry/transforms';
import type { Point, Polygon } from '../../src/game/geometry/types';

const sum = (ps: Polygon[]) => ps.reduce((s, p) => s + area(p), 0);
const close = (p: Point, q: Point) => {
  expect(p[0]).toBeCloseTo(q[0], 9);
  expect(p[1]).toBeCloseTo(q[1], 9);
};

describe('simplifyPath', () => {
  it('keeps the ends and drops collinear jitter', () => {
    const pts: Point[] = Array.from({ length: 50 }, (_, i) => [i * 0.1, (i % 2) * 0.01]);
    const s = simplifyPath(pts);
    expect(s).toEqual([pts[0], pts[49]]);
  });

  it('caps the point count, keeping corners', () => {
    const pts: Point[] = Array.from({ length: 400 }, (_, i) => [i * 0.05, Math.sin(i / 6) * 2]);
    const s = simplifyPath(pts, 24);
    expect(s.length).toBeLessThanOrEqual(24);
    expect(s.length).toBeGreaterThan(6);
    expect(s[0]).toBe(pts[0]);
    expect(s[s.length - 1]).toBe(pts[399]);
  });

  it('with zero tolerance keeps every real corner of a short path', () => {
    const zig: Point[] = [[0, 0], [1, 1], [2, 0], [3, 1]];
    expect(simplifyPath(zig, 24, 0)).toEqual(zig);
  });
});

describe('polylineSelfIntersects', () => {
  it('accepts a zigzag', () => {
    expect(polylineSelfIntersects([[0, 0], [1, 1], [2, 0], [3, 1]])).toBe(false);
  });
  it('detects a loop and a fold-back', () => {
    expect(polylineSelfIntersects([[0, 0], [2, 0], [2, 2], [1, -1]])).toBe(true);
    expect(polylineSelfIntersects([[0, 0], [2, 0], [1, 0]])).toBe(true);
  });
});

describe('splitPolygonByPolyline', () => {
  const plank = rect(0, 0, 8, 3);

  it('splits along a zigzag, conserving area', () => {
    const r = splitPolygonByPolyline(plank, [[4, 0], [4.75, 0.75], [3.25, 2.25], [4, 3]]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces).toHaveLength(2);
    expect(sum(r.pieces)).toBeCloseTo(24, 9);
    expect(r.pieces.map(area).sort()).toEqual([12, 12]);
  });

  it('cuts a knob out of an edge (path leaves through the edge it entered)', () => {
    const r = splitPolygonByPolyline(plank, [[3.5, -0.5], [3.5, 1], [4.5, 1], [4.5, -0.5]]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces.map(area).sort((a, b) => a - b)).toEqual([1, 23]);
  });

  it('continues straight beyond the ends, like the saw (concave stock → 3 pieces)', () => {
    const u: Polygon = [[0, 0], [1, 0], [1, 2], [2, 2], [2, 0], [3, 0], [3, 3], [0, 3]];
    const r = splitPolygonByPolyline(u, [[-0.5, 1], [0.5, 1]]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces).toHaveLength(3);
    expect(sum(r.pieces)).toBeCloseTo(area(u), 9);
  });

  it('rejects self-intersecting paths, slivers and misses', () => {
    expect(splitPolygonByPolyline(plank, [[2, -1], [2, 4], [5, 4], [5, 1], [1, 1]])).toEqual({ ok: false, reason: 'self-intersecting' });
    expect(splitPolygonByPolyline(plank, [[0.01, -1], [0.01, 4]])).toEqual({ ok: false, reason: 'sliver' });
    expect(splitPolygonByPolyline(plank, [[-1, 5], [9, 5]])).toEqual({ ok: false, reason: 'no-intersection' });
    expect(splitPolygonByPolyline(plank, [[1, 1]])).toEqual({ ok: false, reason: 'degenerate-line' });
  });
});

describe('chisel notch', () => {
  const plank = rect(0, 0, 4, 2);

  it('notches a corner and returns the chiselled square as an offcut', () => {
    const r = chiselNotch(plank, [0.2, 0]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.offcuts.map(area)).toEqual([0.25]);
    expect(bounds(r.offcuts[0])).toEqual({ minX: 0, minY: 0, maxX: 0.5, maxY: 0.5 });
    expect(r.remainder.map(area)).toEqual([7.75]);
  });

  it('snaps the notch to the 0.5 grid along the edge and keeps it on the edge', () => {
    expect(bounds(notchShape(plank, [1.6, 0.05]) as Polygon)).toEqual({ minX: 1.5, minY: 0, maxX: 2, maxY: 0.5 });
    expect(bounds(notchShape(plank, [3.99, 2]) as Polygon)).toEqual({ minX: 3.5, minY: 1.5, maxX: 4, maxY: 2 });
  });

  it('reaches inwards on slanted edges', () => {
    const tri: Polygon = [[0, 0], [4, 0], [0, 4]];
    const sq = notchShape(tri, [2, 2]) as Polygon;
    expect(area(sq)).toBeCloseTo(0.25, 9);
    const c: Point = [sq.reduce((s, p) => s + p[0], 0) / 4, sq.reduce((s, p) => s + p[1], 0) / 4];
    expect(c[0] + c[1]).toBeLessThan(4);
  });

  it('notching through a thin strip leaves two pieces, conserving area', () => {
    const r = chiselNotch(rect(0, 0, 4, 0.5), [2.1, 0]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.remainder).toHaveLength(2);
    expect(sum([...r.remainder, ...r.offcuts])).toBeCloseTo(2, 9);
  });

  it('dovetail: a trapezoid wider at depth, its mouth on the grid and a grid step clear of the corners', () => {
    const d = { flare: 0.125 };
    const mid = notchShape(plank, [1.6, 0.05], d) as Polygon;
    expect(mid).toEqual([[1.5, 0], [2, 0], [2.125, 0.5], [1.375, 0.5]]);
    expect(area(mid)).toBeCloseTo(0.3125, 9);
    // A tap at the corner moves the mouth in to x = 0.5 (a square notch would sit at 0).
    expect(bounds(notchShape(plank, [0.1, 0], d) as Polygon)).toEqual({ minX: 0.375, minY: 0, maxX: 1.125, maxY: 0.5 });
    const r = chiselNotch(plank, [3.9, 2], d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.remainder).toHaveLength(1);
    expect(sum([...r.remainder, ...r.offcuts])).toBeCloseTo(8, 9);
    // The 2-long side edges only just fit a socket; a 1-long edge does not.
    expect(chiselNotch(rect(0, 0, 1, 3), [0.5, 0], d)).toEqual({ ok: false, reason: 'edge-too-short' });
  });

  it('rejects taps away from an edge and edges shorter than the notch', () => {
    expect(chiselNotch(plank, [2, 1])).toEqual({ ok: false, reason: 'no-edge' });
    expect(chiselNotch([[0, 0], [0.3, 0], [0.3, 3], [0, 3]], [0.15, 0])).toEqual({ ok: false, reason: 'edge-too-short' });
  });
});

describe('glue geometry', () => {
  it('measures shared boundary', () => {
    expect(sharedBoundaryLength(rect(0, 0, 2, 2), rect(2, 0, 2, 2))).toBeCloseTo(2, 9);
    expect(sharedBoundaryLength(rect(0, 0, 2, 2), rect(2, 1.5, 2, 2))).toBeCloseTo(0.5, 9);
    expect(sharedBoundaryLength(rect(0, 0, 2, 2), rect(2.1, 0, 2, 2))).toBe(0);
    expect(sharedBoundaryLength(rect(0, 0, 2, 2), rect(2, 2, 2, 2))).toBe(0); // corner only
  });

  it('merges touching pieces into one simple polygon', () => {
    const r = mergePolygons(rect(0, 0, 2, 2), rect(2, 0, 2, 2));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.shape).toHaveLength(4);
  });

  it('refuses overlaps, rings and separate pieces', () => {
    expect(mergePolygons(rect(0, 0, 2, 2), rect(1, 0, 2, 2))).toEqual({ ok: false, reason: 'overlapping' });
    const u: Polygon = [[0, 0], [1, 0], [1, 2], [2, 2], [2, 0], [3, 0], [3, 3], [0, 3]];
    expect(mergePolygons(u, rect(1, 1, 1, 1)).ok).toBe(true);
    expect(mergePolygons(u, rect(0, -1, 3, 1))).toEqual({ ok: false, reason: 'hole' });
    expect(mergePolygons(rect(0, 0, 1, 1), rect(3, 3, 1, 1))).toEqual({ ok: false, reason: 'not-touching' });
  });
});

describe('flipped transforms', () => {
  const t: Transform = { rot: 30, tx: 2, ty: -1, flip: true };

  it('mirrors before rotating and round-trips through the inverse', () => {
    close(applyTransform({ rot: 0, tx: 0, ty: 0, flip: true }, [1, 2]), [-1, 2]);
    close(applyTransform({ rot: 90, tx: 0, ty: 0, flip: true }, [1, 0]), [0, -1]);
    close(invertPoint(t, applyTransform(t, [3, 4])), [3, 4]);
  });

  it('keeps the flag through translate and rotate, and preserves area', () => {
    expect(translateTransform(t, 1, 1).flip).toBe(true);
    expect(rotateAbout(t, 90, [0, 0]).flip).toBe(true);
    expect(area(transformPolygon(t, rect(0, 0, 3, 2)))).toBeCloseTo(6, 7);
  });

  it('mirrorAbout flips left↔right in world space and twice is the identity', () => {
    const base: Transform = { rot: 90, tx: 5, ty: 5 };
    const m = mirrorAbout(base, 5);
    expect(m.flip).toBe(true);
    for (const p of [[0, 0], [2, 1], [-1, 3]] as Point[]) {
      const w = applyTransform(base, p);
      close(applyTransform(m, p), [10 - w[0], w[1]]);
    }
    expect(sameTransform(mirrorAbout(m, 5), base)).toBe(true);
    expect('flip' in mirrorAbout(m, 5)).toBe(false);
  });
});
