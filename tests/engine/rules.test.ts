import { describe, expect, it } from 'vitest';
import { area, rect } from '../../src/game/geometry/polygon';
import {
  cutPieces,
  hitTestPieces,
  snapCutLine,
  snapPlacement,
  worldPolygon,
  type Piece,
} from '../../src/game/engine/rules';

let n = 0;
const id = () => `t${n++}`;
const plank = (shape = rect(0, 0, 6, 2), transform = { rot: 0, tx: 0, ty: 0 }): Piece => ({
  id: id(),
  shape,
  transform,
  material: 'oak',
});
const total = (ps: Piece[]) => ps.reduce((s, p) => s + area(p.shape), 0);

describe('cutPieces', () => {
  it('splits a crossed piece and counts one cut', () => {
    const r = cutPieces([plank()], [3, -1], [3, 3], id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.cuts).toBe(1);
    expect(r.pieces).toHaveLength(2);
    expect(total(r.pieces)).toBeCloseTo(12, 9);
  });

  it('requires the stroke to cross the piece', () => {
    const r = cutPieces([plank()], [3, -1], [3, 1], id);
    expect(r).toEqual({ ok: false, reason: 'not-across' });
  });

  it('rejects strokes that miss the wood', () => {
    expect(cutPieces([plank()], [10, -1], [10, 5], id)).toEqual({ ok: false, reason: 'missed' });
  });

  it('rejects very short strokes', () => {
    expect(cutPieces([plank()], [3, 1], [3.1, 1], id)).toEqual({ ok: false, reason: 'too-short' });
  });

  it('cuts rotated and translated pieces in their own frame', () => {
    // 6x2 plank rotated 90° and moved: occupies x∈[8,10], y∈[0,6] in world.
    const p = plank(rect(0, 0, 6, 2), { rot: 90, tx: 10, ty: 0 });
    const w = worldPolygon(p);
    const xs = w.map((q) => q[0]);
    expect(Math.min(...xs)).toBe(8);
    const r = cutPieces([p], [7, 3], [11, 3], id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces.map((q) => area(q.shape)).sort()).toEqual([6, 6]);
    // Children keep the parent's transform: shapes stay in plank frame.
    expect(r.pieces.every((q) => q.transform.rot === 90)).toBe(true);
  });

  it('cuts every piece the stroke crosses, one cut each', () => {
    const a = plank(rect(0, 0, 2, 2));
    const b = plank(rect(3, 0, 2, 2));
    const r = cutPieces([a, b], [-1, 1], [6, 1], id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.cuts).toBe(2);
    expect(r.pieces).toHaveLength(4);
  });

  it('does not cut a piece the stroke only enters', () => {
    const a = plank(rect(0, 0, 2, 2));
    const b = plank(rect(3, 0, 2, 2));
    const r = cutPieces([a, b], [-1, 1], [4, 1], id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.cuts).toBe(1);
    expect(r.pieces).toHaveLength(3);
  });

  it('rejects a cut along an edge', () => {
    const r = cutPieces([plank()], [-1, 2], [7, 2], id);
    expect(r.ok).toBe(false);
  });
});

describe('snapping', () => {
  it('locks a sloppy stroke onto grid marks', () => {
    const s = snapCutLine([plank()], [3.08, -0.5], [2.93, 2.6], 0.3);
    expect(s.locked).toHaveLength(2);
    expect(s.a[0]).toBeCloseTo(3, 9);
    expect(s.b[0]).toBeCloseTo(3, 9);
  });

  it('never snaps a crossing stroke onto an edge (regression)', () => {
    const p = plank(rect(0, 0, 4, 1));
    const s = snapCutLine([p], [0.2, -0.5], [0.2, 1.5], 0.3);
    const r = cutPieces([p], s.a, s.b, id);
    expect(r.ok).toBe(true);
  });

  it('locks onto vertices for diagonals', () => {
    const s = snapCutLine([plank(rect(0, 0, 4, 2))], [-0.4, -0.1], [4.3, 2.2], 0.35);
    expect(s.locked.map((p) => p.map((v) => Math.round(v * 1e6) / 1e6))).toEqual([
      [0, 0],
      [4, 2],
    ]);
  });

  it('snaps placement vertex-to-vertex', () => {
    const p = plank(rect(0, 0, 2, 2));
    const res = snapPlacement(p, { rot: 0, tx: 5.1, ty: 4.85 }, [], [rect(5, 5, 2, 2)], 0.4);
    expect(res.snapped).toBe(true);
    expect(res.transform.tx).toBeCloseTo(5);
    expect(res.transform.ty).toBeCloseTo(5);
  });

  it('hit-tests the topmost piece using real geometry', () => {
    const tri = plank([[0, 0], [4, 0], [0, 4]]);
    // Inside the bounding box but outside the triangle.
    expect(hitTestPieces([tri], [3.5, 3.5])).toBeUndefined();
    expect(hitTestPieces([tri], [1, 1])?.id).toBe(tri.id);
  });
});
