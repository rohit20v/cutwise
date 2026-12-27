import { describe, expect, it } from 'vitest';
import { closeCalls } from '../../src/app/components/closeCall';
import { plankArea } from '../../src/game/engine/rules';
import { scoreLevel } from '../../src/game/engine/scoring';
import { runSolution } from '../../src/game/engine/solutionRunner';
import { bossChapter } from '../../src/game/levels/levelIndex';
import { ALL_LEVELS } from '../../src/game/levels/levelRegistry';

/**
 * Regression: "Close call · 0% waste" fired on ~109 of 153 levels. A correct solve always wastes exactly
 * the level's spare wood, so zero waste is never a close call; only the genuine triggers remain.
 */
describe('close calls across all levels', () => {
  const rows = ALL_LEVELS.map((level) => {
    const run = runSolution(level);
    const r = scoreLevel(run.report, run.cuts, level.parCuts, plankArea(level))!;
    const boss = !!bossChapter(level.id);
    return { level, r, boss, calls: closeCalls(r, boss).map((c) => c.label) };
  });

  it('every intended solution solves', () => {
    expect(rows.every((x) => x.r)).toBe(true);
  });

  it('the close-call rate drops to the genuine triggers (boss planks at par)', () => {
    const any = rows.filter((x) => x.calls.length > 0);
    expect(any.every((x) => x.calls.length === 1 && x.calls[0] === 'Boss at par')).toBe(true);
    expect(any.length).toBe(rows.filter((x) => x.boss && x.r.cuts === x.r.parCuts).length);
    expect(any.length / rows.length).toBeLessThan(0.25);
  });
});
