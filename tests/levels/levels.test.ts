import { describe, expect, it } from 'vitest';
import { area, bounds } from '../../src/game/geometry/polygon';
import { unionAll, regionsArea, intersect, toPC, multiToPC } from '../../src/game/geometry/boolean';
import { LEVELS, CATEGORY_ORDER } from '../../src/game/levels/levelRegistry';
import { BOARD } from '../../src/game/levels/levelTypes';
import { runSolution } from '../../src/game/engine/solutionRunner';
import { scoreLevel } from '../../src/game/engine/scoring';


describe('campaign', () => {
  it('has at least 15 levels across all four categories with unique ids', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(15);
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
    for (const c of CATEGORY_ORDER) expect(LEVELS.some((l) => l.category === c)).toBe(true);
  });

  it('starts every level with unique plank geometry', () => {
    const keys = LEVELS.map((l) => JSON.stringify([l.plank.shape, l.target]));
    expect(new Set(keys).size).toBe(LEVELS.length);
  });
});

describe.each(LEVELS.map((l) => [l.id, l] as const))('level %s', (_id, level) => {
  it('fits on the board and does not start overlapping the target', () => {
    for (const poly of [level.plank.shape, ...level.target]) {
      const b = bounds(poly);
      expect(b.minX).toBeGreaterThanOrEqual(0);
      expect(b.minY).toBeGreaterThanOrEqual(0);
      expect(b.maxX).toBeLessThanOrEqual(BOARD.width);
      expect(b.maxY).toBeLessThanOrEqual(BOARD.height);
    }
    const overlap = regionsArea(intersect(toPC(level.plank.shape), multiToPC(level.target)));
    expect(overlap).toBeLessThan(1e-9);
  });

  it('has enough material for the target', () => {
    const targetArea = regionsArea(unionAll(level.target));
    expect(area(level.plank.shape)).toBeGreaterThanOrEqual(targetArea - 1e-9);
  });

  it('is solved by its intended solution at par, using the gameplay rules', () => {
    const run = runSolution(level);
    expect(run.errors).toEqual([]);
    expect(run.cuts).toBe(level.parCuts);
    expect(run.report.issues).toEqual([]);
    expect(run.report.solved).toBe(true);
    // Material is conserved by every cut.
    const total = run.pieces.reduce((s, p) => s + area(p.shape), 0);
    expect(total).toBeCloseTo(area(level.plank.shape), 9);
    // The assembly matches essentially exactly, not just within tolerance.
    expect(run.report.missingArea).toBeLessThan(1e-6);
    expect(run.report.extraArea).toBeLessThan(1e-6);
    expect(run.report.overlapArea).toBeLessThan(1e-6);
    const result = scoreLevel(run.report, run.cuts, level.parCuts, area(level.plank.shape));
    expect(result?.stars).toBe(3);
  });

  it('is not already solved by the uncut plank', () => {
    const run = runSolution({ ...level, solution: [] });
    expect(run.report.solved).toBe(false);
  });
});
