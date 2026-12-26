import { describe, expect, it } from 'vitest';
import { generatePuzzle } from '../../src/game/modes/generator';
import { runSolution } from '../../src/game/engine/solutionRunner';
import { bounds, area } from '../../src/game/geometry/polygon';
import { intersect, multiToPC, toPC, regionsArea } from '../../src/game/geometry/boolean';

const difficultyFor = (seed: number) => 1 + (seed % 10);

describe('generator', () => {
  it('500 seeds: every puzzle solves at par through the real rules and sits in the board areas', () => {
    let rearranged = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const g = generatePuzzle(seed, difficultyFor(seed));
      const run = runSolution(g.level);
      expect(run.errors, `seed ${seed}`).toEqual([]);
      expect(run.report.solved, `seed ${seed}`).toBe(true);
      expect(run.cuts, `seed ${seed}`).toBe(g.level.parCuts);
      if (g.recipe === 'rearrange') {
        rearranged++;
        expect(g.zeroWaste).toBe(true);
        expect(run.report.usedArea).toBeCloseTo(area(g.level.plank.shape), 6);
      }
      const tb = bounds(g.level.target.flat());
      expect(tb.minX).toBeGreaterThanOrEqual(0.5 - 1e-9);
      expect(tb.maxX).toBeLessThanOrEqual(11.5 + 1e-9);
      expect(tb.minY).toBeGreaterThanOrEqual(0.5 - 1e-9);
      expect(tb.maxY).toBeLessThanOrEqual(9 + 1e-9);
      const pb = bounds(g.level.plank.shape);
      expect(pb.minY).toBeGreaterThanOrEqual(9.5 - 1e-9);
      expect(pb.maxY).toBeLessThanOrEqual(17.5 + 1e-9);
      expect(regionsArea(intersect(multiToPC(g.level.target), toPC(g.level.plank.shape)))).toBe(0);
      for (const p of run.pieces) expect(area(p.shape)).toBeGreaterThanOrEqual(0.5);
    }
    expect(rearranged).toBeGreaterThan(50);
  }, 60_000);

  it('one-cut puzzles have par 1 and a cut-out recipe', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const g = generatePuzzle(seed, difficultyFor(seed), { oneCut: true });
      expect(g.level.parCuts).toBe(1);
      expect(g.recipe).toBe('cutout');
      expect(runSolution(g.level).report.solved).toBe(true);
    }
  });

  it('is deterministic per seed and varies across seeds', () => {
    expect(generatePuzzle(42, 5)).toEqual(generatePuzzle(42, 5));
    expect(JSON.stringify(generatePuzzle(42, 5).level)).not.toBe(JSON.stringify(generatePuzzle(43, 5).level));
  });

  it('stays within the time budget (< 30 ms average, < 30 ms at the 95th percentile)', () => {
    generatePuzzle(0, 5); // warm up
    const times: number[] = [];
    for (let seed = 1000; seed < 1200; seed++) {
      const t = performance.now();
      generatePuzzle(seed, difficultyFor(seed));
      times.push(performance.now() - t);
    }
    expect(times.reduce((a, b) => a + b, 0) / times.length).toBeLessThan(30);
    expect(times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)]).toBeLessThan(30);
  });
});
