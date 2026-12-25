import { describe, expect, it } from 'vitest';
import { area, rect, translatePolygon } from '../../src/game/geometry/polygon';
import {
  angleDiff,
  applyTransform,
  invertPoint,
  normalizeDeg,
  rotateAbout,
  transformPolygon,
  type Transform,
} from '../../src/game/geometry/transforms';
import { validateAssembly } from '../../src/game/geometry/validation';
import { scoreLevel } from '../../src/game/engine/scoring';

describe('transforms', () => {
  it('rotates by exact multiples of 90°', () => {
    const t: Transform = { rot: 90, tx: 0, ty: 0 };
    expect(applyTransform(t, [1, 0])).toEqual([0, 1]);
    expect(applyTransform({ rot: 180, tx: 0, ty: 0 }, [1, 2])).toEqual([-1, -2]);
    expect(applyTransform({ rot: 270, tx: 0, ty: 0 }, [1, 0])).toEqual([0, -1]);
  });
  it('round-trips through the inverse', () => {
    const t: Transform = { rot: 37.5, tx: 3.2, ty: -1.1 };
    const p = invertPoint(t, applyTransform(t, [2.5, 7]));
    expect(p[0]).toBeCloseTo(2.5, 10);
    expect(p[1]).toBeCloseTo(7, 10);
  });
  it('rotates about a pivot', () => {
    const t = rotateAbout({ rot: 0, tx: 0, ty: 0 }, 90, [1, 1]);
    // The pivot is fixed.
    expect(applyTransform(t, [1, 1])).toEqual([1, 1]);
    expect(applyTransform(t, [2, 1])).toEqual([1, 2]);
  });
  it('preserves area under rotation and translation', () => {
    const poly = [[0, 0], [5, 0], [3, 2], [0, 4]] as const;
    const moved = transformPolygon({ rot: 33, tx: 10, ty: -4 }, [...poly]);
    expect(area(moved)).toBeCloseTo(area([...poly]), 7);
  });
  it('normalises angles', () => {
    expect(normalizeDeg(-90)).toBe(270);
    expect(normalizeDeg(720)).toBe(0);
    expect(normalizeDeg(359.9999999999)).toBe(0);
    expect(angleDiff(10, 350)).toBe(20);
    expect(angleDiff(350, 10)).toBe(-20);
  });
});

describe('validateAssembly', () => {
  const target = [rect(0, 0, 4, 2)];

  it('accepts an exact assembly from two pieces', () => {
    const r = validateAssembly([rect(0, 0, 2, 2), rect(2, 0, 2, 2)], target);
    expect(r.solved).toBe(true);
    expect(r.missingArea).toBeCloseTo(0);
    expect(r.extraArea).toBeCloseTo(0);
  });

  it('accepts rotated and translated pieces that land exactly', () => {
    // A 2x2 square built from two triangles, one rotated 180° and translated.
    const tri = [[0, 0], [2, 0], [0, 2]] as const;
    const placed = transformPolygon({ rot: 180, tx: 6, ty: 2 }, [...tri]);
    const r = validateAssembly([transformPolygon({ rot: 0, tx: 4, ty: 0 }, [...tri]), placed], [rect(4, 0, 2, 2)]);
    expect(r.solved).toBe(true);
  });

  it('tolerates tiny touch inaccuracies', () => {
    const r = validateAssembly([rect(0.004, 0, 2, 2), rect(2, 0.003, 2, 2)], target);
    expect(r.solved).toBe(true);
  });

  it('rejects missing material', () => {
    const r = validateAssembly([rect(0, 0, 2, 2)], target);
    expect(r.solved).toBe(false);
    expect(r.issues).toContain('missing');
    expect(r.missingArea).toBeCloseTo(4);
  });

  it('rejects material outside the target', () => {
    const r = validateAssembly([rect(0, 0, 2, 2), rect(2, 0, 3, 2)], target);
    expect(r.solved).toBe(false);
    expect(r.issues).toContain('extra');
  });

  it('rejects overlapping pieces even if the outline is covered', () => {
    const r = validateAssembly([rect(0, 0, 4, 2), rect(1, 0, 2, 2)], target);
    expect(r.solved).toBe(false);
    expect(r.issues).toContain('overlap');
  });

  it('rejects a misaligned placement', () => {
    const r = validateAssembly([translatePolygon(rect(0, 0, 4, 2), 0.4, 0)], target);
    expect(r.solved).toBe(false);
  });

  it('rejects a wrong rotation even when the area matches', () => {
    const r = validateAssembly([rect(1, -1, 2, 4)], target);
    expect(r.solved).toBe(false);
  });

  it('ignores offcuts that do not touch the target', () => {
    const r = validateAssembly([rect(0, 0, 4, 2), rect(0, 10, 4, 2)], target);
    expect(r.solved).toBe(true);
    expect(r.usedPieces).toEqual([0]);
    expect(r.usedArea).toBe(8);
  });

  it('reports empty when nothing is placed', () => {
    const r = validateAssembly([rect(0, 10, 4, 2)], target);
    expect(r.solved).toBe(false);
    expect(r.issues).toContain('empty');
  });
});

describe('scoring and waste', () => {
  const solved = validateAssembly([rect(0, 0, 4, 2)], [rect(0, 0, 4, 2)]);

  it('computes waste and efficiency from areas', () => {
    const res = scoreLevel(solved, 1, 1, 12)!;
    expect(res.wasteArea).toBe(4);
    expect(res.wastePct).toBeCloseTo(1 / 3);
    expect(res.efficiency).toBeCloseTo(2 / 3);
    expect(res.stars).toBe(3);
  });

  it('rewards fewer cuts', () => {
    const atPar = scoreLevel(solved, 1, 1, 8)!;
    const over = scoreLevel(solved, 3, 1, 8)!;
    expect(atPar.score).toBeGreaterThan(over.score);
    expect(over.stars).toBe(1);
    expect(scoreLevel(solved, 2, 1, 8)!.stars).toBe(2);
    expect(atPar.score).toBe(1000);
  });

  it('never scores an incorrect solution', () => {
    const wrong = validateAssembly([rect(0, 0, 2, 2)], [rect(0, 0, 4, 2)]);
    expect(scoreLevel(wrong, 0, 1, 8)).toBeNull();
  });
});
