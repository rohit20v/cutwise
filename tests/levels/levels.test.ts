import { describe, expect, it } from 'vitest';
import { area, bounds } from '../../src/game/geometry/polygon';
import { unionAll, regionsArea, intersect, toPC, multiToPC } from '../../src/game/geometry/boolean';
import { ALL_LEVELS, LEVELS, LOG_LEVELS, chapters } from '../../src/game/levels/levelRegistry';
import { LOG_SIDES } from '../../src/game/levels/logShapes';
import { BOARD } from '../../src/game/levels/levelTypes';
import { runSolution, solutionCutChords } from '../../src/game/engine/solutionRunner';
import { scoreLevel } from '../../src/game/engine/scoring';


describe('campaign', () => {
  it('has at least 15 levels with unique ids, grouped into chapters', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(15);
    expect(new Set(ALL_LEVELS.map((l) => l.id)).size).toBe(ALL_LEVELS.length);
    expect(chapters().reduce((n, c) => n + c.levels.length, 0)).toBe(LEVELS.length);
  });

  it('follows the difficulty curve: rise 1–20, breather 21–25, rise again', () => {
    const d = LEVELS.map((l) => l.difficulty);
    for (const v of d) {
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(10);
    }
    // 1–20: steadily rising (small dips of ≤ 0.5 allowed).
    for (let i = 1; i < Math.min(20, d.length); i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1] - 0.5);
    if (d.length >= 20) expect(d[19]).toBeGreaterThanOrEqual(d[0] + 6);
    // 21–25: noticeably easier than the level-20 peak, but not trivial.
    for (let i = 20; i < Math.min(25, d.length); i++) {
      expect(d[i]).toBeLessThanOrEqual(d[19] - 2);
      expect(d[i]).toBeGreaterThanOrEqual(3.5);
    }
    // 26+: rising again, ending at the top of the scale.
    if (d.length > 25) {
      expect(d[25]).toBeGreaterThanOrEqual(Math.max(...d.slice(20, 25)));
      for (let i = 26; i < d.length; i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1] - 0.5);
    }
    if (d.length >= 40) expect(d[d.length - 1]).toBeGreaterThanOrEqual(9.5);
  });

  it('round-log track: log material only, rising difficulty, 15°-compatible logs', () => {
    expect(LEVELS.every((l) => l.plank.material !== 'log')).toBe(true);
    const d = LOG_LEVELS.map((l) => l.difficulty);
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThanOrEqual(d[i - 1] - 0.5);
    for (const l of LOG_LEVELS) {
      expect(l.plank.material).toBe('log');
      expect(l.coach).toBeUndefined();
    }
    expect(360 % LOG_SIDES).toBe(0);
    expect((360 / LOG_SIDES) % 15 === 0 || 15 % (360 / LOG_SIDES) === 0).toBe(true);
  });

  it('keeps the coached tutorial levels first', () => {
    expect(LEVELS.slice(0, 3).map((l) => l.coach)).toEqual(['cut', 'move', 'rotate']);
    expect(LEVELS.slice(3).every((l) => !l.coach)).toBe(true);
  });

  it('starts every level with unique plank geometry', () => {
    const keys = ALL_LEVELS.map((l) => JSON.stringify([l.plank.shape, l.target]));
    expect(new Set(keys).size).toBe(ALL_LEVELS.length);
  });
});

describe.each(ALL_LEVELS.map((l) => [l.id, l] as const))('level %s', (_id, level) => {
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

describe('solutionCutChords (backdrop cutting plans)', () => {
  it.each(LEVELS.map((l) => [l.id, l] as const))('%s: one group per effective cut, chords inside the plank', (_id, level) => {
    const groups = solutionCutChords(level);
    expect(groups.length).toBeGreaterThan(0);
    expect(groups.reduce((s, g) => s + g.length, 0)).toBeGreaterThanOrEqual(level.parCuts);
    const b = bounds(level.plank.shape);
    for (const g of groups)
      for (const [p, q] of g)
        for (const [x, y] of [p, q]) {
          expect(x).toBeGreaterThanOrEqual(b.minX - 1e-6);
          expect(x).toBeLessThanOrEqual(b.maxX + 1e-6);
          expect(y).toBeGreaterThanOrEqual(b.minY - 1e-6);
          expect(y).toBeLessThanOrEqual(b.maxY + 1e-6);
        }
  });
});
