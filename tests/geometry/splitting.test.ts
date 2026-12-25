import { describe, expect, it } from 'vitest';
import { area, rect } from '../../src/game/geometry/polygon';
import { splitPolygonByLine } from '../../src/game/geometry/splitting';
import type { Polygon } from '../../src/game/geometry/types';

const sum = (ps: Polygon[]) => ps.reduce((s, p) => s + area(p), 0);

describe('splitPolygonByLine', () => {
  it('splits a rectangle vertically into two equal halves', () => {
    const r = splitPolygonByLine(rect(0, 0, 6, 2), [3, -1], [3, 3]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces).toHaveLength(2);
    expect(r.pieces.map(area).sort()).toEqual([6, 6]);
  });

  it('splits diagonally corner to corner (through vertices)', () => {
    const r = splitPolygonByLine(rect(0, 0, 4, 2), [0, 0], [4, 2]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces).toHaveLength(2);
    for (const p of r.pieces) {
      expect(p).toHaveLength(3);
      expect(area(p)).toBeCloseTo(4, 9);
    }
  });

  it('accepts a free-angle cut and conserves area', () => {
    const poly = rect(0, 0, 5, 3);
    const r = splitPolygonByLine(poly, [0.37, -2], [4.11, 5.3]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(sum(r.pieces)).toBeCloseTo(area(poly), 9);
  });

  it('rejects a line that misses the polygon', () => {
    const r = splitPolygonByLine(rect(0, 0, 4, 2), [10, 0], [10, 5]);
    expect(r).toEqual({ ok: false, reason: 'no-intersection' });
  });

  it('rejects a cut along an edge', () => {
    const r = splitPolygonByLine(rect(0, 0, 4, 2), [-1, 2], [5, 2]);
    expect(r).toEqual({ ok: false, reason: 'along-edge' });
  });

  it('rejects a line that only touches a vertex', () => {
    const r = splitPolygonByLine(rect(0, 0, 4, 2), [3, -1], [5, 1]);
    expect(r.ok).toBe(false);
  });

  it('rejects a degenerate (zero-length) line', () => {
    expect(splitPolygonByLine(rect(0, 0, 4, 2), [1, 1], [1, 1])).toEqual({ ok: false, reason: 'degenerate-line' });
  });

  it('rejects slivers', () => {
    const r = splitPolygonByLine(rect(0, 0, 4, 2), [0.005, -1], [0.005, 3]);
    expect(r).toEqual({ ok: false, reason: 'sliver' });
  });

  it('handles nearly parallel cuts without numerical failure', () => {
    const poly = rect(0, 0, 10, 2);
    const r = splitPolygonByLine(poly, [-1, 1], [11, 1 + 1e-7]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(sum(r.pieces)).toBeCloseTo(20, 9);
  });

  it('splits a concave polygon into three pieces with one line', () => {
    const chevron: Polygon = [[2, 11], [4, 11], [6, 13], [8, 11], [10, 11], [6, 15]];
    const r = splitPolygonByLine(chevron, [0, 13], [12, 13]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces).toHaveLength(3);
    expect(sum(r.pieces)).toBeCloseTo(area(chevron), 9);
    expect(r.pieces.map(area).sort((a, b) => a - b)).toEqual([4, 4, 4]);
  });

  it('splits an L-shape along a line that partly coincides with an edge', () => {
    const L: Polygon = [[3, 11], [7, 11], [7, 13], [9, 13], [9, 15], [3, 15]];
    const r = splitPolygonByLine(L, [2, 13], [10, 13]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces.map(area).sort((a, b) => a - b)).toEqual([8, 12]);
  });

  it('supports successive cuts with area conserved', () => {
    let pieces: Polygon[] = [rect(0, 0, 4, 4)];
    const lines: [[number, number], [number, number]][] = [
      [[0, 0], [4, 4]],
      [[4, 0], [0, 4]],
      [[2, -1], [2, 5]],
    ];
    for (const [a, b] of lines) {
      const next: Polygon[] = [];
      for (const p of pieces) {
        const r = splitPolygonByLine(p, a, b);
        if (r.ok) next.push(...r.pieces);
        else next.push(p);
      }
      pieces = next;
    }
    expect(pieces).toHaveLength(6);
    expect(sum(pieces)).toBeCloseTo(16, 9);
  });

  it('removes kerf material only when explicitly requested', () => {
    const poly = rect(0, 0, 4, 2);
    const r = splitPolygonByLine(poly, [2, -1], [2, 3], { kerf: 0.1 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(sum(r.pieces)).toBeCloseTo(8 - 0.2, 9);
  });

  it('splits a polygonal round log through its centre', () => {
    const log: Polygon = Array.from({ length: 64 }, (_, i) => {
      const a = (i / 64) * Math.PI * 2;
      return [Math.cos(a) * 3, Math.sin(a) * 3] as const;
    });
    const r = splitPolygonByLine(log, [-4, 0.3], [4, -0.2]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(sum(r.pieces)).toBeCloseTo(area(log), 7);
  });

  it('cuts aimed at a corner never leave a microscopic sliver', () => {
    // Line passes 3e-7 from vertex (4,2): without snapping this would leave a ~1e-7 sliver.
    const r = splitPolygonByLine(rect(0, 0, 4, 2), [0, 0], [4, 2 + 3e-7]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces).toHaveLength(2);
    expect(r.pieces.map((p) => p.length).sort()).toEqual([3, 3]);
  });

  it('splits a 24-gon log along a 60° line through rounded rim vertices', () => {
    const R = 3;
    const log: Polygon = Array.from({ length: 24 }, (_, k) => {
      const t = (k * Math.PI) / 12;
      return [Math.round((6 + R * Math.cos(t)) * 1e6) / 1e6, Math.round((13 + R * Math.sin(t)) * 1e6) / 1e6] as const;
    });
    const r = splitPolygonByLine(log, log[4], log[16]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces).toHaveLength(2);
    expect(sum(r.pieces)).toBeCloseTo(area(log), 6);
  });
});
