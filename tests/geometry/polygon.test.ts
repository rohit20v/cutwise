import { describe, expect, it } from 'vitest';
import {
  area,
  centroid,
  cleanPolygon,
  pointInPolygon,
  pointOnBoundary,
  rect,
  regularPolygon,
  signedArea,
} from '../../src/game/geometry/polygon';
import { lineIntersection, linePolygonChords, segmentIntersection } from '../../src/game/geometry/intersections';

describe('area', () => {
  it('computes rectangle area', () => {
    expect(area(rect(0, 0, 4, 2))).toBe(8);
  });
  it('is orientation independent but signed area flips', () => {
    const r = rect(1, 1, 3, 5);
    expect(signedArea(r)).toBe(-signedArea([...r].reverse()));
    expect(area([...r].reverse())).toBe(15);
  });
  it('computes triangle and concave polygon areas', () => {
    expect(area([[0, 0], [4, 0], [0, 3]])).toBe(6);
    // L-shape: 4x2 + 6x2
    expect(area([[3, 11], [7, 11], [7, 13], [9, 13], [9, 15], [3, 15]])).toBe(20);
  });
  it('approximates a circle with a regular polygon', () => {
    const c = regularPolygon(0, 0, 1, 256);
    expect(area(c)).toBeCloseTo(Math.PI, 3);
  });
  it('computes centroids', () => {
    expect(centroid(rect(0, 0, 4, 2))).toEqual([2, 1]);
    const c = centroid([[0, 0], [3, 0], [0, 3]]);
    expect(c[0]).toBeCloseTo(1);
    expect(c[1]).toBeCloseTo(1);
  });
});

describe('cleanPolygon', () => {
  it('removes duplicates, closing points and collinear vertices', () => {
    const p = cleanPolygon([[0, 0], [1, 0], [2, 0], [2, 0], [2, 2], [0, 2], [0, 0]]);
    expect(p).toEqual([[0, 0], [2, 0], [2, 2], [0, 2]]);
  });
  it('rejects degenerate polygons', () => {
    expect(cleanPolygon([[0, 0], [1, 1], [2, 2]])).toEqual([]);
    expect(cleanPolygon([[0, 0], [1, 0]])).toEqual([]);
  });
});

describe('point classification', () => {
  const sq = rect(0, 0, 2, 2);
  it('detects inside/outside', () => {
    expect(pointInPolygon([1, 1], sq)).toBe(true);
    expect(pointInPolygon([3, 1], sq)).toBe(false);
  });
  it('detects boundary', () => {
    expect(pointOnBoundary([2, 1], sq)).toBe(true);
    expect(pointOnBoundary([1, 1], sq)).toBe(false);
  });
});

describe('intersections', () => {
  it('intersects crossing segments', () => {
    const hit = segmentIntersection([0, 0], [2, 2], [0, 2], [2, 0]);
    expect(hit?.point).toEqual([1, 1]);
  });
  it('returns null for parallel and non-overlapping segments', () => {
    expect(segmentIntersection([0, 0], [2, 0], [0, 1], [2, 1])).toBeNull();
    expect(segmentIntersection([0, 0], [1, 0], [2, -1], [2, 1])).toBeNull();
  });
  it('handles nearly parallel lines without blowing up', () => {
    const p = lineIntersection([0, 0], [10, 0], [0, 1], [10, 1 - 1e-6]);
    expect(p).not.toBeNull();
    expect(Number.isFinite(p![0])).toBe(true);
    expect(lineIntersection([0, 0], [10, 0], [0, 1], [10, 1])).toBeNull();
  });
  it('computes interior chords of a convex polygon', () => {
    const chords = linePolygonChords(rect(0, 0, 4, 2), [-1, 1], [5, 1]);
    expect(chords).toHaveLength(1);
    expect(chords[0].p0[0]).toBeCloseTo(0);
    expect(chords[0].p1[0]).toBeCloseTo(4);
    expect(chords[0].length).toBeCloseTo(4);
  });
  it('computes multiple chords through a concave polygon', () => {
    const chevron: [number, number][] = [[2, 11], [4, 11], [6, 13], [8, 11], [10, 11], [6, 15]];
    // Line just above the inner apex crosses both arms separately.
    const chords = linePolygonChords(chevron, [0, 12], [12, 12]);
    expect(chords).toHaveLength(2);
  });
  it('excludes lines running along an edge', () => {
    expect(linePolygonChords(rect(0, 0, 4, 2), [-1, 0], [5, 0])).toHaveLength(0);
  });
  it('produces a single chord for a line through a vertex and an edge', () => {
    const chords = linePolygonChords(rect(0, 0, 4, 4), [0, 0], [4, 4]);
    expect(chords).toHaveLength(1);
    expect(chords[0].length).toBeCloseTo(Math.SQRT2 * 4);
  });
});
