import { describe, expect, it } from 'vitest';
import { makeOrder, constraintMet } from '../../src/game/modes/commissions';
import { BOARD_SIZE, commissionDifficulty, defaultModes, sanitiseModes } from '../../src/game/modes/store';
import { runSolution } from '../../src/game/engine/solutionRunner';

describe('modes store sanitiser', () => {
  it('falls back to defaults for junk', () => {
    for (const junk of [null, 5, 'x', [], undefined, { commissions: 7 }]) {
      const d = sanitiseModes(junk);
      expect(d.commissions.board).toHaveLength(BOARD_SIZE);
      expect(d.relaxed).toBe(false);
    }
  });

  it('clamps numbers, drops bad orders, refills the board and ignores prototype pollution', () => {
    const d = sanitiseModes(
      JSON.parse(
        '{"relaxed":"yes","timeAttackBest":1e99,"rushBest":{"solved":-4,"streak":"3"},"__proto__":{"polluted":1},' +
          '"commissions":{"done":-1,"nextSeed":"a","board":[{"seed":7,"difficulty":99},{"seed":"x","difficulty":"y"},null,{"seed":1.9,"difficulty":2.2}]}}',
      ),
    );
    expect(d.relaxed).toBe(false);
    expect(d.timeAttackBest).toBe(9999);
    expect(d.rushBest).toEqual({ solved: 0, streak: 0 });
    expect(d.commissions.done).toBe(0);
    expect(d.commissions.board).toHaveLength(BOARD_SIZE);
    expect(d.commissions.board[0]).toEqual({ seed: 7, difficulty: 10 });
    expect(d.commissions.board[1]).toEqual({ seed: 1, difficulty: 2 });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('difficulty grows gently and is capped', () => {
    expect(commissionDifficulty(0)).toBe(1.5);
    expect(commissionDifficulty(10)).toBeGreaterThan(commissionDifficulty(2));
    expect(commissionDifficulty(1e6)).toBe(7);
    expect(defaultModes().commissions.board.length).toBe(BOARD_SIZE);
  });
});

describe('commission orders', () => {
  it('are deterministic, valid and carry a satisfiable constraint', () => {
    for (let seed = 0; seed < 60; seed++) {
      const o = makeOrder({ seed, difficulty: 1 + (seed % 7) });
      expect(makeOrder({ seed, difficulty: 1 + (seed % 7) }).customer).toEqual(o.customer);
      const run = runSolution(o.puzzle.level);
      expect(run.report.solved).toBe(true);
      expect(constraintMet(o, run.cuts, o.constraint === 'zerowaste' ? 0 : 1)).toBe(true);
      if (o.constraint === 'zerowaste') expect(o.puzzle.zeroWaste).toBe(true);
    }
  });
});
